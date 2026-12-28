import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { isWithinBusinessHours, nextBusinessWindow } from "./domain/businessHours.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { updateConversation } from "./services/conversations.js";
import { completeReminder, countNeedsReminders, dismissReminder, dispatchDueReminders, listReminders, resolveReminder, snoozeReminder } from "./services/reminders.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const DAY = 86_400_000;
let app: FastifyInstance;
let ip = 0;

async function tenant(label: string) {
  const t = await prisma.tenant.create({ data: { name: `rec-${label}-${suffix}` } });
  let n = 0;
  const mk = () => {
    const i = n++;
    return createOrder(prisma, { tenantId: t.id, customer: { fullName: `Cliente Recordatorio${"abcdef"[i]} Apellido`, phone: `303300${1000 + i}` }, device: { type: "Lavadora", brand: "LG", fault: "No enciende" } });
  };
  /** Equipo terminado sin reparar: queda esperando retiro y se programan los recordatorios de retiro. */
  const waiting = async () => {
    const o = await mk();
    await changeStatus(prisma, o.id, "RETURN_READY", { note: "x", returnReason: "x" });
    return o;
  };
  /** Recordatorios de cotización a mano, con la fecha que se quiera. */
  const quoteReminders = async (orderId: string, offsetsDays: number[]) => {
    for (const d of offsetsDays) await prisma.reminder.create({ data: { orderId, kind: "QUOTE_DAILY", dueAt: new Date(Date.now() + d * DAY) } });
  };
  /** Equipo con la cotización enviada: es cuando corren los recordatorios de cotización. */
  const quoted = async () => {
    const o = await mk();
    await prisma.order.update({ where: { id: o.id }, data: { status: "QUOTE_SENT" } });
    return o;
  };
  /** Envía lo vencido de este negocio, en un momento dentro del horario de atención. */
  const dispatch = () => dispatchDueReminders(prisma, nextBusinessWindow(new Date()), { tenantId: t.id });
  return { id: t.id, mk, waiting, quoteReminders, quoted, dispatch };
}

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "r".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("recordatorios: lista", () => {
  it("al terminar un equipo quedan por enviar el diario de «ya está listo» y el aviso final; el reciclaje no es un mensaje", async () => {
    const t = await tenant("prox");
    await t.waiting();
    const next = await listReminders(prisma, t.id, "next");
    expect(next.items.map((i) => i.kind).sort()).toEqual(["PICKUP_DAILY", "PICKUP_FINAL_60D"]);
    const daily = next.items.find((i) => i.kind === "PICKUP_DAILY")!;
    expect(daily.step).toEqual({ n: 1, of: 7 });
    expect(daily.text).toContain("ya está listo para que lo recojas");
    expect(next.items.every((i) => i.state === "SCHEDULED" && i.need === null)).toBe(true);
    expect(next.counts).toEqual({ today: 0, needs: 0, sentWeek: 0 });
    expect(next.items.find((i) => i.kind === "PICKUP_FINAL_60D")!.text).toContain("último aviso");
  });

  it("de la cotización se muestra solo el próximo, con su lugar (1 de 3) y el texto que le llegará", async () => {
    const t = await tenant("paso");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [1, 2, 3]);
    const { items } = await listReminders(prisma, t.id, "next");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "QUOTE_DAILY", step: { n: 1, of: 3 }, order: { code: o.code } });
    expect(items[0]!.text).toContain("cotización");
  });

  it("muestra el valor de la última cotización y el nombre del cliente", async () => {
    const t = await tenant("monto");
    const o = await t.quoted();
    await prisma.quote.create({ data: { orderId: o.id, version: 1, laborCost: 100000, partsCost: 90000, total: 190000, status: "SENT" } });
    await t.quoteReminders(o.id, [1]);
    const [item] = (await listReminders(prisma, t.id, "next")).items;
    expect(item!.order.amount).toBe(190000);
    expect(item!.customer.fullName).toContain("Cliente Recordatorio");
  });

  it("ordena por cuándo sale: lo más próximo primero", async () => {
    const t = await tenant("orden");
    const [a, b] = [await t.quoted(), await t.quoted()];
    await t.quoteReminders(a.id, [3]);
    await t.quoteReminders(b.id, [1]);
    expect((await listReminders(prisma, t.id, "next")).items.map((i) => i.order.code)).toEqual([b.code, a.code]);
  });
});

describe("recordatorios: envío automático", () => {
  it("al vencer se envía solo: aviso en el chat del cliente, evento, y pasa a Enviados", async () => {
    const t = await tenant("envio");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-3, -2, -1, 10]); // 10: el envío simulado cae en la siguiente ventana de atención (hasta 3 días después)
    expect(await t.dispatch()).toBe(1);
    const sent = await prisma.reminder.findMany({ where: { orderId: o.id, sentAt: { not: null } }, include: { message: true } });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message).toMatchObject({ template: "quote_reminder", status: "QUEUED", direction: "OUT" });
    expect(sent[0]!.message!.body).toContain(o.code);
    // Los vencidos anteriores quedan reemplazados: el cliente recibe uno solo.
    expect(await prisma.reminder.count({ where: { orderId: o.id, cancelledAt: { not: null } } })).toBe(2);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "REMINDER_SENT" } })).toBe(1);
    const next = await listReminders(prisma, t.id, "next");
    expect(next.items).toHaveLength(1);
    expect(next.items[0]).toMatchObject({ state: "SCHEDULED", step: { n: 2, of: 2 } });
    expect(next.counts.sentWeek).toBe(1);
    const [item] = (await listReminders(prisma, t.id, "sent")).items;
    expect(item).toMatchObject({ state: "SENT", message: { status: "QUEUED" } });
    // Una segunda vuelta no repite nada.
    expect(await t.dispatch()).toBe(0);
    expect(await prisma.message.count({ where: { orderId: o.id, template: "quote_reminder" } })).toBe(1);
  });

  it("fuera del horario de atención no envía nada", async () => {
    const t = await tenant("domingo");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-1]);
    const sunday = new Date("2030-01-06T15:00:00Z"); // domingo, 10:00 a. m. en Colombia
    expect(isWithinBusinessHours(sunday)).toBe(false);
    expect(await dispatchDueReminders(prisma, sunday, { tenantId: t.id })).toBe(0);
    expect(await prisma.reminder.count({ where: { orderId: o.id, sentAt: null, cancelledAt: null } })).toBe(1);
  });

  it("si el equipo ya no está en esa etapa, el recordatorio se cancela sin enviar nada", async () => {
    const t = await tenant("etapa");
    const o = await t.mk(); // en revisión: no hay cotización que recordar
    await t.quoteReminders(o.id, [-1]);
    expect(await t.dispatch()).toBe(0);
    expect(await prisma.reminder.count({ where: { orderId: o.id, cancelledAt: { not: null } } })).toBe(1);
    expect(await prisma.message.count({ where: { orderId: o.id, template: "quote_reminder" } })).toBe(0);
  });

  it("con el aviso final vencido, los diarios ya no se mandan", async () => {
    const t = await tenant("final");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id, kind: { in: ["PICKUP_DAILY", "PICKUP_FINAL_60D"] } }, data: { dueAt: new Date(Date.now() - DAY) } });
    expect(await t.dispatch()).toBe(1);
    const templates = (await prisma.message.findMany({ where: { orderId: o.id, template: { in: ["pickup_daily", "pickup_final"] } } })).map((m) => m.template);
    expect(templates).toEqual(["pickup_final"]);
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "PICKUP_DAILY", cancelledAt: { not: null } } })).toBe(7);
  });

  it("el diario de «ya está listo»: sale uno por día aunque se hayan juntado varios, y en reparar de nuevo no sale", async () => {
    const t = await tenant("diario");
    const o = await t.waiting();
    const daily = await prisma.reminder.findMany({ where: { orderId: o.id, kind: "PICKUP_DAILY" }, orderBy: { dueAt: "asc" } });
    expect(daily).toHaveLength(7);
    // Tres vencidos de golpe (por ejemplo, un fin de semana de por medio): sale un solo aviso y los otros quedan reemplazados.
    await prisma.reminder.updateMany({ where: { id: { in: daily.slice(0, 3).map((r) => r.id) } }, data: { dueAt: new Date(Date.now() - DAY) } });
    expect(await t.dispatch()).toBe(1);
    expect(await prisma.message.count({ where: { orderId: o.id, template: "pickup_daily" } })).toBe(1);
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "PICKUP_DAILY", sentAt: { not: null } } })).toBe(1);
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "PICKUP_DAILY", cancelledAt: { not: null }, sentAt: null } })).toBe(2);
    expect(await t.dispatch()).toBe(0); // no se repite el mismo día
    // Al entregar, los que faltan se cancelan.
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await prisma.reminder.count({ where: { orderId: o.id, sentAt: null, cancelledAt: null } })).toBe(0);
  });

  it("dos vueltas a la vez mandan un solo aviso", async () => {
    const t = await tenant("doble");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-1]);
    const [a, b] = await Promise.all([t.dispatch(), t.dispatch()]);
    expect(a + b).toBe(1);
    expect(await prisma.message.count({ where: { orderId: o.id, template: "quote_reminder" } })).toBe(1);
  });

  it("con alguien atendiendo el chat, el aviso queda retenido y lo pide a una persona; al devolver el chat se libera", async () => {
    const t = await tenant("retenido");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-1]);
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t.id } });
    await prisma.conversation.update({ where: { id: conv.id }, data: { botPaused: true } });
    expect(await t.dispatch()).toBe(1);
    const next = await listReminders(prisma, t.id, "next");
    expect(next.items[0]).toMatchObject({ state: "NEEDS", need: "HELD", message: { status: "HELD" } });
    expect(await countNeedsReminders(prisma, t.id)).toBe(1);
    await updateConversation(prisma, t.id, conv.id, "resume");
    expect(await countNeedsReminders(prisma, t.id)).toBe(0);
    expect((await listReminders(prisma, t.id, "sent")).items[0]).toMatchObject({ state: "SENT", message: { status: "QUEUED" } });
  });

  it("un aviso que WhatsApp no pudo entregar lo pide a una persona; resolverlo a mano lo saca", async () => {
    const t = await tenant("fallo");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-1]);
    await t.dispatch();
    const r = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, sentAt: { not: null } } });
    await prisma.message.update({ where: { id: r.messageId! }, data: { status: "FAILED" } });
    expect((await listReminders(prisma, t.id, "next")).items[0]).toMatchObject({ id: r.id, need: "FAILED" });
    await resolveReminder(prisma, t.id, r.id);
    expect(await countNeedsReminders(prisma, t.id)).toBe(0);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "REMINDER_DONE" } })).toBe(1);
    await expect(resolveReminder(prisma, t.id, r.id)).rejects.toThrow("ya se resolvió");
  });

  it("no se resuelve a mano uno que salió bien o que todavía no sale", async () => {
    const t = await tenant("noresol");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-1, 2]);
    await t.dispatch();
    for (const r of await prisma.reminder.findMany({ where: { orderId: o.id, cancelledAt: null } })) {
      await expect(resolveReminder(prisma, t.id, r.id)).rejects.toThrow("no necesita");
    }
  });
});

describe("recordatorios: acciones", () => {
  it("confirmar el reciclaje pasa el equipo a reciclado y cierra lo que quedaba", async () => {
    const t = await tenant("recic");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const recycle = (await listReminders(prisma, t.id, "next")).items.find((d) => d.need === "RECYCLE")!;
    expect(recycle.kind).toBe("AUTO_RECYCLE");
    expect(await countNeedsReminders(prisma, t.id)).toBe(1);
    await completeReminder(prisma, t.id, recycle.id);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("RECYCLED");
    expect(await prisma.reminder.count({ where: { orderId: o.id, sentAt: null, cancelledAt: null } })).toBe(0);
    await expect(completeReminder(prisma, t.id, recycle.id)).rejects.toThrow("ya se confirmó");
  });

  it("no se recicla si el último aviso no ha salido o salió hace menos de 24 horas", async () => {
    const t = await tenant("aviso60");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    await t.dispatch(); // deja el último aviso «por enviar»
    const recycle = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind: "AUTO_RECYCLE" } });
    await expect(completeReminder(prisma, t.id, recycle.id)).rejects.toThrow("Por enviar");

    const final = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind: "PICKUP_FINAL_60D" } });
    const sentAt = new Date();
    await prisma.message.update({ where: { id: final.messageId! }, data: { status: "SENT", sentAt } });
    await expect(completeReminder(prisma, t.id, recycle.id, sentAt)).rejects.toThrow("menos de 24 horas");
    await completeReminder(prisma, t.id, recycle.id, new Date(sentAt.getTime() + DAY));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("RECYCLED");
  });

  it("dos toques a la vez en el de reciclaje reciclan una sola vez", async () => {
    const t = await tenant("carrerarec");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const recycle = (await listReminders(prisma, t.id, "next")).items.find((d) => d.kind === "AUTO_RECYCLE")!;
    const results = await Promise.allSettled([completeReminder(prisma, t.id, recycle.id), completeReminder(prisma, t.id, recycle.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, toStatus: "RECYCLED" } })).toBe(1);
  });

  it("el reciclaje no se confirma antes del plazo, y los demás recordatorios no se marcan a mano", async () => {
    const t = await tenant("antes");
    const o = await t.waiting();
    const recycle = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind: "AUTO_RECYCLE" } });
    await expect(completeReminder(prisma, t.id, recycle.id)).rejects.toThrow("Todavía no");
    const pickup = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind: "PICKUP_DAILY" } });
    await expect(completeReminder(prisma, t.id, pickup.id)).rejects.toThrow("lo envía el sistema");
  });

  it("posponer lo corre a un horario de atención y reemplaza a los vencidos anteriores", async () => {
    const t = await tenant("posp");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-3, -1]);
    const latest = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id }, orderBy: { dueAt: "desc" } });
    const dueAt = await snoozeReminder(prisma, t.id, latest.id, 3);
    expect(dueAt.getTime()).toBeGreaterThan(Date.now() + 2 * DAY);
    expect(isWithinBusinessHours(dueAt)).toBe(true);
    expect((await listReminders(prisma, t.id, "next")).items[0]!.dueAt).toEqual(dueAt);
    expect(await prisma.reminder.count({ where: { orderId: o.id, cancelledAt: { not: null } } })).toBe(1);
    expect(await t.dispatch()).toBe(0); // ya no está vencido
  });

  it("posponer un recordatorio de retiro no puede pasar al siguiente del mismo equipo", async () => {
    const t = await tenant("ordenret");
    const o = await t.waiting();
    // Se deja un solo diario para mover ese.
    const [keep, ...rest] = await prisma.reminder.findMany({ where: { orderId: o.id, kind: "PICKUP_DAILY" }, orderBy: { dueAt: "asc" } });
    await prisma.reminder.deleteMany({ where: { id: { in: rest.map((r) => r.id) } } });
    expect(keep).toBeTruthy();
    const at = async (kind: "PICKUP_DAILY" | "PICKUP_FINAL_60D" | "AUTO_RECYCLE", days: number) => {
      const r = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind } });
      await prisma.reminder.update({ where: { id: r.id }, data: { dueAt: new Date(Date.now() + days * DAY) } });
      return r.id;
    };
    const first = await at("PICKUP_DAILY", -1);
    await at("PICKUP_FINAL_60D", 5);
    await at("AUTO_RECYCLE", 6);
    // 10 días pasarían el aviso final (en 5 días): se rechaza con el motivo y nada cambia.
    await expect(snoozeReminder(prisma, t.id, first, 10)).rejects.toThrow("aviso final");
    expect((await prisma.reminder.findUniqueOrThrow({ where: { id: first } })).dueAt.getTime()).toBeLessThan(Date.now());
    // 2 días sí caben antes del aviso final.
    const dueAt = await snoozeReminder(prisma, t.id, first, 2);
    expect(dueAt.getTime()).toBeLessThan(Date.now() + 5 * DAY);
    // Y el aviso final tampoco puede pasar el reciclaje (en 6 días).
    const final = await at("PICKUP_FINAL_60D", -1);
    await expect(snoozeReminder(prisma, t.id, final, 20)).rejects.toThrow("reciclaje");
  });

  it("al reciclaje se le pueden dar más días", async () => {
    const t = await tenant("masdias");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const recycle = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind: "AUTO_RECYCLE" } });
    await snoozeReminder(prisma, t.id, recycle.id, 7);
    expect(await countNeedsReminders(prisma, t.id)).toBe(0);
  });

  it.each([0, -1, 31, 1.5, Number.NaN])("posponer %s días se rechaza", async (days) => {
    const t = await tenant(`pdias${String(days)}`);
    const o = await t.quoted();
    await t.quoteReminders(o.id, [1]);
    const r = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id } });
    await expect(snoozeReminder(prisma, t.id, r.id, days)).rejects.toThrow("de 1 a 30 días");
  });

  it("«No enviar este aviso» lo cancela, deja evento, no se envía y queda en el historial", async () => {
    const t = await tenant("desc");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-2, -1]);
    const latest = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id }, orderBy: { dueAt: "desc" } });
    await dismissReminder(prisma, t.id, latest.id);
    expect(await t.dispatch()).toBe(0);
    expect((await listReminders(prisma, t.id, "next")).items).toEqual([]);
    expect((await listReminders(prisma, t.id, "sent")).items.every((h) => h.state === "CANCELLED")).toBe(true);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "REMINDER_DISMISSED" } })).toBe(1);
    await expect(dismissReminder(prisma, t.id, latest.id)).rejects.toThrow("ya se descartó");
    await expect(snoozeReminder(prisma, t.id, latest.id, 1)).rejects.toThrow("ya se descartó");
  });

  it("no se pospone ni se descarta uno que ya se envió", async () => {
    const t = await tenant("yaenv");
    const o = await t.quoted();
    await t.quoteReminders(o.id, [-1]);
    await t.dispatch();
    const r = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id } });
    await expect(snoozeReminder(prisma, t.id, r.id, 1)).rejects.toThrow("ya se envió");
    await expect(dismissReminder(prisma, t.id, r.id)).rejects.toThrow("ya se envió");
  });

  it("si el equipo se entrega, el reciclaje deja de pedir confirmación", async () => {
    const t = await tenant("entrega");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    expect(await countNeedsReminders(prisma, t.id)).toBe(1);
    await changeStatus(prisma, o.id, "DELIVERED", { note: "x" });
    expect(await countNeedsReminders(prisma, t.id)).toBe(0);
    expect(await t.dispatch()).toBe(0);
  });
});

describe("recordatorios: aislamiento y HTTP", () => {
  async function login(label: string) {
    const t = await tenant(label);
    const user = `${label}_${suffix}_${++ip}`;
    await prisma.user.create({ data: { username: user, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
    const remoteAddress = `10.8.${++ip}.1`;
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: user, password: "clave-segura-123" }, remoteAddress });
    return { ...t, headers: { cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}` }, remoteAddress };
  }

  it("un negocio no ve, no envía ni toca los recordatorios de otro", async () => {
    const [a, b] = [await tenant("iso-a"), await tenant("iso-b")];
    const o = await a.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const recycle = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind: "AUTO_RECYCLE" } });
    expect((await listReminders(prisma, b.id, "next")).items).toEqual([]);
    expect(await countNeedsReminders(prisma, b.id)).toBe(0);
    expect(await b.dispatch()).toBe(0);
    await expect(completeReminder(prisma, b.id, recycle.id)).rejects.toThrow("no encontrado");
    await expect(snoozeReminder(prisma, b.id, recycle.id, 1)).rejects.toThrow("no encontrado");
    await expect(dismissReminder(prisma, b.id, recycle.id)).rejects.toThrow("no encontrado");
    await expect(resolveReminder(prisma, b.id, recycle.id)).rejects.toThrow("no encontrado");
    expect(await countNeedsReminders(prisma, a.id)).toBe(1);
  });

  it("sin sesión todo se rechaza", async () => {
    for (const [method, url] of [["GET", "/reminders"], ["GET", "/reminders/count"], ["POST", "/reminders/x/complete"], ["POST", "/reminders/x/snooze"], ["POST", "/reminders/x/dismiss"], ["POST", "/reminders/x/resolve"]] as const) {
      expect((await app.inject({ method, url, payload: method === "POST" ? {} : undefined })).statusCode).toBe(401);
    }
  });

  it("ver → contar → posponer → descartar, por HTTP", async () => {
    const b = await login("http");
    const o = await b.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const opts = { headers: b.headers, remoteAddress: b.remoteAddress };
    const list = await app.inject({ method: "GET", url: "/reminders?view=next", ...opts });
    expect(list.statusCode).toBe(200);
    const body = list.json<{ counts: { needs: number }; items: { id: string; kind: string; need: string | null }[] }>();
    expect(body.counts.needs).toBe(1);
    expect((await app.inject({ method: "GET", url: "/reminders/count", ...opts })).json()).toEqual({ count: 1 });
    const recycle = body.items.find((i) => i.need === "RECYCLE")!;
    const pickup = body.items.find((i) => i.kind === "PICKUP_DAILY")!;
    expect((await app.inject({ method: "POST", url: `/reminders/${pickup.id}/complete`, ...opts })).statusCode).toBe(400); // lo envía el sistema
    expect((await app.inject({ method: "POST", url: `/reminders/${pickup.id}/resolve`, ...opts })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: `/reminders/${recycle.id}/snooze`, payload: { days: 0 }, ...opts })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: `/reminders/${recycle.id}/snooze`, payload: { days: 7 }, ...opts })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/reminders/count", ...opts })).json()).toEqual({ count: 0 });
    expect((await app.inject({ method: "POST", url: `/reminders/${pickup.id}/dismiss`, ...opts })).statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/reminders?view=due", ...opts })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/reminders/inexistente/dismiss", ...opts })).statusCode).toBe(404);
  });

  it("el detalle del equipo trae sus recordatorios: lo próximo primero, luego lo descartado, sin mezclar negocios", async () => {
    const b = await login("detalle");
    const other = await tenant("detalle-otro");
    const o = await b.quoted();
    const ajeno = await other.quoted();
    await b.quoteReminders(o.id, [1, 2, 3]);
    await other.quoteReminders(ajeno.id, [1]);
    const opts = { headers: b.headers, remoteAddress: b.remoteAddress };
    const detail = async () => (await app.inject({ method: "GET", url: `/orders/${o.id}`, ...opts })).json<{ reminders: { id: string; state: string }[] }>().reminders;
    expect((await detail()).map((r) => r.state)).toEqual(["SCHEDULED"]); // de la cotización, solo el próximo
    const first = (await detail())[0]!;
    expect((await app.inject({ method: "POST", url: `/reminders/${first.id}/dismiss`, ...opts })).statusCode).toBe(204);
    expect((await detail()).map((r) => r.state)).toEqual(["SCHEDULED", "CANCELLED"]);
    // el equipo de otro negocio no se ve (404) y sus recordatorios no se filtran
    expect((await app.inject({ method: "GET", url: `/orders/${ajeno.id}`, ...opts })).statusCode).toBe(404);
  });
});
