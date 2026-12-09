import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { isWithinBusinessHours } from "./domain/businessHours.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { completeReminder, countDueReminders, dismissReminder, listReminders, snoozeReminder } from "./services/reminders.js";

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
  return { id: t.id, mk, waiting, quoteReminders };
}

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "r".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("recordatorios: lista", () => {
  it("lo que se programa al terminar un equipo aparece en Próximos, uno por tipo, y nada vence todavía", async () => {
    const t = await tenant("prox");
    await t.waiting();
    const up = await listReminders(prisma, t.id, "upcoming");
    expect(up.items.map((i) => i.kind).sort()).toEqual(["AUTO_RECYCLE", "PICKUP_30D", "PICKUP_FINAL_60D"]);
    expect(up.items.every((i) => i.state === "UPCOMING")).toBe(true);
    expect(up.counts).toEqual({ due: 0, upcoming: 3 });
    expect((await listReminders(prisma, t.id, "due")).items).toEqual([]);
  });

  it("varios vencidos del mismo equipo y tipo son una sola tarea (el más reciente)", async () => {
    const t = await tenant("dedup");
    const o = await t.mk();
    await t.quoteReminders(o.id, [-3, -2, -1, 2]);
    const due = await listReminders(prisma, t.id, "due");
    expect(due.items).toHaveLength(1);
    expect(due.items[0]).toMatchObject({ state: "DUE", order: { code: o.code }, customer: { phone: expect.any(String) as string } });
    expect(await countDueReminders(prisma, t.id)).toBe(1);
    expect((await listReminders(prisma, t.id, "upcoming")).items).toHaveLength(1);
  });

  it("muestra el valor de la última cotización y el nombre del cliente", async () => {
    const t = await tenant("monto");
    const o = await t.mk();
    await prisma.quote.create({ data: { orderId: o.id, version: 1, laborCost: 100000, partsCost: 90000, total: 190000, status: "SENT" } });
    await t.quoteReminders(o.id, [-1]);
    const [item] = (await listReminders(prisma, t.id, "due")).items;
    expect(item!.order.amount).toBe(190000);
    expect(item!.customer.fullName).toContain("Cliente Recordatorio");
  });

  it("ordena lo más atrasado primero", async () => {
    const t = await tenant("orden");
    const [a, b] = [await t.mk(), await t.mk()];
    await t.quoteReminders(a.id, [-1]);
    await t.quoteReminders(b.id, [-5]);
    expect((await listReminders(prisma, t.id, "due")).items.map((i) => i.order.code)).toEqual([b.code, a.code]);
  });
});

describe("recordatorios: acciones", () => {
  it("atender marca todos los vencidos de ese equipo y tipo, deja un evento y pasa al historial", async () => {
    const t = await tenant("hecho");
    const o = await t.mk();
    await t.quoteReminders(o.id, [-3, -2, -1]);
    const [item] = (await listReminders(prisma, t.id, "due")).items;
    await completeReminder(prisma, t.id, item!.id);
    expect((await listReminders(prisma, t.id, "due")).items).toEqual([]);
    const hist = (await listReminders(prisma, t.id, "history")).items;
    expect(hist).toHaveLength(3);
    expect(hist.every((h) => h.state === "DONE" && h.handledAt)).toBe(true);
    const events = await prisma.orderEvent.findMany({ where: { orderId: o.id, type: "REMINDER_DONE" } });
    expect(events).toHaveLength(1);
    expect(events[0]!.note).toContain("cotización");
    await expect(completeReminder(prisma, t.id, item!.id)).rejects.toThrow("ya se atendió");
  });

  it("dos toques a la vez: uno se atiende y el otro se rechaza, sin eventos duplicados", async () => {
    const t = await tenant("carrera");
    const o = await t.mk();
    await t.quoteReminders(o.id, [-1]);
    const [item] = (await listReminders(prisma, t.id, "due")).items;
    const results = await Promise.allSettled([completeReminder(prisma, t.id, item!.id), completeReminder(prisma, t.id, item!.id), dismissReminder(prisma, t.id, item!.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: { in: ["REMINDER_DONE", "REMINDER_DISMISSED"] } } })).toBe(1);
  });

  it("dos toques a la vez en el de reciclaje reciclan una sola vez", async () => {
    const t = await tenant("carrerarec");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const recycle = (await listReminders(prisma, t.id, "due")).items.find((d) => d.kind === "AUTO_RECYCLE")!;
    const results = await Promise.allSettled([completeReminder(prisma, t.id, recycle.id), completeReminder(prisma, t.id, recycle.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, toStatus: "RECYCLED" } })).toBe(1);
  });

  it("no se puede atender uno que todavía no vence", async () => {
    const t = await tenant("futuro");
    const o = await t.mk();
    await t.quoteReminders(o.id, [3]);
    const [item] = (await listReminders(prisma, t.id, "upcoming")).items;
    await expect(completeReminder(prisma, t.id, item!.id)).rejects.toThrow("todavía no vence");
  });

  it("posponer lo corre a un horario de atención y reemplaza a los vencidos anteriores", async () => {
    const t = await tenant("posp");
    const o = await t.mk();
    await t.quoteReminders(o.id, [-3, -1]);
    const [item] = (await listReminders(prisma, t.id, "due")).items;
    const dueAt = await snoozeReminder(prisma, t.id, item!.id, 3);
    expect(dueAt.getTime()).toBeGreaterThan(Date.now() + 2 * DAY);
    expect(isWithinBusinessHours(dueAt)).toBe(true);
    expect((await listReminders(prisma, t.id, "due")).items).toEqual([]);
    expect((await listReminders(prisma, t.id, "upcoming")).items[0]!.dueAt).toEqual(dueAt);
    expect(await prisma.reminder.count({ where: { orderId: o.id, cancelledAt: { not: null } } })).toBe(1);
  });

  it("posponer un recordatorio de retiro no puede pasar al siguiente del mismo equipo", async () => {
    const t = await tenant("orden");
    const o = await t.waiting();
    const at = async (kind: "PICKUP_30D" | "PICKUP_FINAL_60D" | "AUTO_RECYCLE", days: number) => {
      const r = await prisma.reminder.findFirstOrThrow({ where: { orderId: o.id, kind } });
      await prisma.reminder.update({ where: { id: r.id }, data: { dueAt: new Date(Date.now() + days * DAY) } });
      return r.id;
    };
    const first = await at("PICKUP_30D", -1);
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

  it.each([0, -1, 31, 1.5, Number.NaN])("posponer %s días se rechaza", async (days) => {
    const t = await tenant(`pdias${String(days)}`);
    const o = await t.mk();
    await t.quoteReminders(o.id, [-1]);
    const [item] = (await listReminders(prisma, t.id, "due")).items;
    await expect(snoozeReminder(prisma, t.id, item!.id, days)).rejects.toThrow("de 1 a 30 días");
  });

  it("descartar lo cancela, deja evento y no vuelve a salir como pendiente", async () => {
    const t = await tenant("desc");
    const o = await t.mk();
    await t.quoteReminders(o.id, [-2, -1]);
    const [item] = (await listReminders(prisma, t.id, "due")).items;
    await dismissReminder(prisma, t.id, item!.id);
    expect(await countDueReminders(prisma, t.id)).toBe(0);
    expect((await listReminders(prisma, t.id, "history")).items.every((h) => h.state === "CANCELLED")).toBe(true);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "REMINDER_DISMISSED" } })).toBe(1);
    await expect(dismissReminder(prisma, t.id, item!.id)).rejects.toThrow("ya se descartó");
    await expect(snoozeReminder(prisma, t.id, item!.id, 1)).rejects.toThrow("ya se descartó");
  });

  it("atender el de reciclaje pasa el equipo a reciclado y cierra lo que quedaba", async () => {
    const t = await tenant("recic");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    const due = (await listReminders(prisma, t.id, "due")).items;
    expect(due).toHaveLength(3);
    const recycle = due.find((d) => d.kind === "AUTO_RECYCLE")!;
    await completeReminder(prisma, t.id, recycle.id);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("RECYCLED");
    expect(await prisma.reminder.count({ where: { orderId: o.id, sentAt: null, cancelledAt: null } })).toBe(0);
  });

  it("si el equipo se entrega, sus recordatorios de retiro dejan de ser tareas", async () => {
    const t = await tenant("entrega");
    const o = await t.waiting();
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date(Date.now() - DAY) } });
    expect(await countDueReminders(prisma, t.id)).toBe(3);
    await changeStatus(prisma, o.id, "DELIVERED", { note: "x" });
    expect(await countDueReminders(prisma, t.id)).toBe(0);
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

  it("un negocio no ve ni toca los recordatorios de otro", async () => {
    const [a, b] = [await tenant("iso-a"), await tenant("iso-b")];
    const o = await a.mk();
    await a.quoteReminders(o.id, [-1]);
    const [item] = (await listReminders(prisma, a.id, "due")).items;
    expect((await listReminders(prisma, b.id, "due")).items).toEqual([]);
    expect(await countDueReminders(prisma, b.id)).toBe(0);
    await expect(completeReminder(prisma, b.id, item!.id)).rejects.toThrow("no encontrado");
    await expect(snoozeReminder(prisma, b.id, item!.id, 1)).rejects.toThrow("no encontrado");
    await expect(dismissReminder(prisma, b.id, item!.id)).rejects.toThrow("no encontrado");
    expect(await countDueReminders(prisma, a.id)).toBe(1);
  });

  it("sin sesión todo se rechaza", async () => {
    for (const [method, url] of [["GET", "/reminders"], ["GET", "/reminders/count"], ["POST", "/reminders/x/complete"], ["POST", "/reminders/x/snooze"], ["POST", "/reminders/x/dismiss"]] as const) {
      expect((await app.inject({ method, url, payload: method === "POST" ? {} : undefined })).statusCode).toBe(401);
    }
  });

  it("ver → contar → posponer → atender, por HTTP", async () => {
    const b = await login("http");
    const o = await b.mk();
    await b.quoteReminders(o.id, [-1]);
    const opts = { headers: b.headers, remoteAddress: b.remoteAddress };
    const list = await app.inject({ method: "GET", url: "/reminders?view=due", ...opts });
    expect(list.statusCode).toBe(200);
    const body = list.json<{ counts: { due: number }; items: { id: string }[] }>();
    expect(body.counts.due).toBe(1);
    expect((await app.inject({ method: "GET", url: "/reminders/count", ...opts })).json()).toEqual({ count: 1 });
    const id = body.items[0]!.id;
    expect((await app.inject({ method: "POST", url: `/reminders/${id}/snooze`, payload: { days: 0 }, ...opts })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: `/reminders/${id}/snooze`, payload: { days: 2 }, ...opts })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/reminders/count", ...opts })).json()).toEqual({ count: 0 });
    expect((await app.inject({ method: "POST", url: `/reminders/${id}/complete`, ...opts })).statusCode).toBe(400); // aún no vence
    expect((await app.inject({ method: "GET", url: "/reminders?view=nada", ...opts })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/reminders/inexistente/dismiss", ...opts })).statusCode).toBe(404);
  });

  it("el detalle del equipo trae sus recordatorios: pendientes primero, luego los atendidos, sin mezclar negocios", async () => {
    const b = await login("detalle");
    const other = await tenant("detalle-otro");
    const o = await b.mk();
    const ajeno = await other.mk();
    await b.quoteReminders(o.id, [-2, -1, 3]);
    await other.quoteReminders(ajeno.id, [-1]);
    const opts = { headers: b.headers, remoteAddress: b.remoteAddress };
    const detail = async () => (await app.inject({ method: "GET", url: `/orders/${o.id}`, ...opts })).json<{ reminders: { id: string; state: string }[] }>().reminders;
    expect((await detail()).map((r) => r.state)).toEqual(["DUE", "UPCOMING"]); // los dos vencidos se muestran como uno
    const due = (await detail())[0]!;
    expect((await app.inject({ method: "POST", url: `/reminders/${due.id}/dismiss`, ...opts })).statusCode).toBe(204);
    expect((await detail()).map((r) => r.state)).toEqual(["UPCOMING", "CANCELLED", "CANCELLED"]);
    // el equipo de otro negocio no se ve (404) y sus recordatorios no se filtran
    expect((await app.inject({ method: "GET", url: `/orders/${ajeno.id}`, ...opts })).statusCode).toBe(404);
  });
});
