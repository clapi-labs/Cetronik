import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { bogotaDay } from "../services/dashboard.js";
import { createOrder } from "../services/orders.js";
import { handleTelegramUpdate } from "./engine.js";
import type { Button, TelegramApi } from "./telegram.js";

/** Requiere la base local con migraciones. Cada bloque usa su propio negocio y su propio chat. */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const made: string[] = [];
let updateId = 1;
let chatSeq = 0;

interface Sent {
  text: string;
  buttons: Button[][];
}

/** Un chat de Daniel con un negocio propio y un bot cuyas respuestas se guardan. */
async function chat(label: string, opts: { now?: () => Date; failSend?: boolean } = {}) {
  const tenantId = (await prisma.tenant.create({ data: { name: `bot-${label}-${suffix}` } })).id;
  made.push(tenantId);
  return chatFor(tenantId, opts);
}

function chatFor(tenantId: string, opts: { now?: () => Date; failSend?: boolean } = {}) {
  const chatId = String(7_000_000_000 + ++chatSeq);
  const sent: Sent[] = [];
  const answered: string[] = [];
  const api: TelegramApi = {
    send: (_chat, text, buttons) => {
      if (opts.failSend) return Promise.reject(new Error("Telegram caído"));
      sent.push({ text, buttons: buttons ?? [] });
      return Promise.resolve();
    },
    answerCallback: (id) => {
      answered.push(id);
      return Promise.resolve();
    },
  };
  const deps = { prisma, api, now: opts.now, log: () => undefined };
  const send = (m: { text?: string; callbackData?: string; callbackId?: string }) =>
    handleTelegramUpdate(deps, { updateId: updateId++, chatId, text: m.text ?? null, callbackData: m.callbackData ?? null, callbackId: m.callbackId ?? null }, { tenantId });
  return {
    tenantId,
    sent,
    answered,
    say: (text: string) => send({ text }),
    press: (callbackData: string, callbackId?: string) => send({ callbackData, callbackId }),
    last: () => sent[sent.length - 1]!,
    texts: () => sent.map((s) => s.text),
    clear: () => void (sent.length = 0),
    /** Los datos del negocio de este chat. */
    orders: () => prisma.order.findMany({ where: { tenantId }, orderBy: { receivedAt: "asc" }, include: { customer: true } }),
    order: (code: string) => prisma.order.findFirstOrThrow({ where: { tenantId, code }, include: { customer: true } }),
    session: () => prisma.botSession.findFirst({ where: { tenantId, chatId } }),
  };
}
type Chat = Awaited<ReturnType<typeof chat>>;

const flat = (s: Sent) => s.buttons.flat();
const dataOf = (s: Sent, textPart: string) => flat(s).find((b) => b.text.includes(textPart))?.data;
const nextMonthDay = () => bogotaDay(new Date(Date.now() + 5 * 86_400_000));

/** Recorre el asistente con respuestas válidas; `overrides` cambia pasos concretos. */
async function register(c: Chat, answers: Partial<Record<string, string>> = {}) {
  const a = {
    name: "María Fernanda Gómez",
    phone: "300 123 4567",
    type: "Lavadora",
    brand: "Samsung",
    model: "WA90",
    fault: "No centrifuga",
    accessories: "-",
    by: "-",
    deposit: "-",
    needed: "-",
    consent: "sí",
    ...answers,
  };
  await c.say("/nuevo");
  for (const k of ["name", "phone", "type", "brand", "model", "fault", "accessories", "by", "deposit"] as const) await c.say(a[k]);
  if (a.deposit !== "-") await c.say(answers.depositPaid ?? "sí");
  await c.say(a.needed);
  // Un cliente ya autorizado salta la pregunta de privacidad.
  if (c.last().text.includes("aviso de privacidad")) await c.say(a.consent);
  if (c.last().text.includes("Revisa y confirma")) await c.say("sí");
}

afterAll(() => prisma.$disconnect());

describe("menú y comandos", () => {
  it("/start da la ayuda con el menú", async () => {
    const c = await chat("start");
    await c.say("/start");
    expect(c.last().text).toContain("/nuevo");
    expect(flat(c.last()).map((b) => b.data)).toEqual(expect.arrayContaining(["cmd:new", "cmd:list", "cmd:summary"]));
  });
  it("acepta el nombre del bot en el comando y mayúsculas", async () => {
    const c = await chat("cmdname");
    await c.say("/AYUDA@cetronik_bot");
    expect(c.last().text).toContain("/nuevo");
  });
  it("un comando desconocido y texto suelto no rompen nada", async () => {
    const c = await chat("unknown");
    await c.say("/inventado");
    expect(c.last().text).toContain("No conozco ese comando");
    await c.say("hola, buenas");
    expect(c.last().text).toContain("No entendí");
    await c.say("   ");
    expect(c.sent).toHaveLength(2);
  });
  it("responde el botón pulsado para quitar el reloj", async () => {
    const c = await chat("answer");
    await c.press("cmd:list", "cb-123");
    expect(c.answered).toEqual(["cb-123"]);
  });
  it("si Telegram falla al enviar, el procesamiento no se cae", async () => {
    const c = await chat("failsend", { failSend: true });
    await expect(c.say("/start")).resolves.toBeUndefined();
  });
});

describe("registrar un equipo", () => {
  it("recorrido completo: crea la orden con todo, el abono, la urgencia y la autorización", async () => {
    const c = await chat("full");
    const day = nextMonthDay();
    await c.say("/nuevo");
    expect(c.last().text).toContain("Nombre completo");
    await c.say("  maría   fernanda gómez ");
    expect(c.last().text).toContain("Celular");
    await c.say("300 123 4567");
    await c.say("Lavadora");
    await c.say("Samsung");
    await c.say("WA90");
    await c.say("No centrifuga y hace ruido");
    await c.say("Manguera y tapa");
    expect(c.last().text).toContain("Quién trae");
    await c.say("Pedro Ruiz 310 987 6543");
    expect(c.last().text).toContain("abono");
    await c.say("50 mil");
    expect(c.last().text).toMatch(/50\.000/);
    await c.say("sí");
    expect(c.last().text).toContain("Para cuándo");
    await c.say(day);
    expect(c.last().text).toContain("aviso de privacidad");
    await c.say("sí");
    expect(c.last().text).toContain("Revisa y confirma");
    expect(c.last().text).toContain("Pedro Ruiz");
    expect(c.last().text).toContain("50.000");
    await c.say("sí");

    expect(c.last().text).toContain("Código: A-00");
    const [o] = await c.orders();
    expect(o).toMatchObject({
      code: "A-00",
      status: "RECEIVED",
      deviceType: "Lavadora",
      brand: "Samsung",
      model: "WA90",
      fault: "No centrifuga y hace ruido",
      accessories: "Manguera y tapa",
      deliveredByName: "Pedro Ruiz",
      deliveredByPhone: expect.stringMatching(/3109876543$/) as string,
      depositAmount: 50000,
      depositPaid: true,
    });
    expect(o!.neededBy?.toISOString().slice(0, 10)).toBe(day);
    expect(o!.customer).toMatchObject({ fullName: "maría fernanda gómez", consentChannel: "VERBAL_LOCAL" });
    expect(o!.customer.consentAt).not.toBeNull();
    expect(await prisma.payment.count({ where: { orderId: o!.id, kind: "DEPOSIT" } })).toBe(1);
    expect(await prisma.message.count({ where: { orderId: o!.id, direction: "OUT", template: "reception" } })).toBe(1);
    expect((await c.session())?.state).toBe("idle");
  });

  it("recorrido mínimo con todos los datos opcionales omitidos por botón", async () => {
    const c = await chat("min");
    await c.say("/nuevo");
    await c.say("Luis Díaz");
    await c.say("3001000002");
    await c.say("Nevera");
    await c.press("w:new.brand:skip");
    await c.press("w:new.model:skip");
    await c.say("No enfría");
    await c.press("w:new.accessories:skip");
    await c.press("w:new.by:skip");
    await c.press("w:new.deposit:skip");
    await c.press("w:new.needed:skip");
    await c.press("w:new.consent:yes");
    await c.press("w:new.confirm:yes");
    const [o] = await c.orders();
    expect(o).toMatchObject({ deviceType: "Nevera", brand: null, model: null, accessories: null, deliveredByName: null, depositAmount: null, neededBy: null });
  });

  it("registra varios equipos seguidos con códigos consecutivos", async () => {
    const c = await chat("seq");
    await register(c);
    await register(c, { name: "Carlos Rojas", phone: "3109876543", type: "Televisor" });
    await register(c, { name: "Luz Pérez", phone: "3205551122", type: "Plancha" });
    expect((await c.orders()).map((o) => o.code)).toEqual(["A-00", "A-01", "A-02"]);
  });

  it.each([
    ["new.name", "Maria", "nombre y apellido"],
    ["new.name", "Maria 123 Gómez", "nombre y apellido"],
    ["new.phone", "123", "no es válido"],
    ["new.phone", "2001234567", "no es válido"],
    ["new.type", "x", "qué equipo"],
    ["new.fault", "?", "la falla"],
  ])("en %s rechaza %j y repite la pregunta", async (state, bad, hint) => {
    const c = await chat(`val-${state}-${bad}`.slice(0, 20));
    await c.say("/nuevo");
    if (state !== "new.name") await c.say("María Gómez");
    if (state !== "new.name" && state !== "new.phone") await c.say("3001234567");
    if (state === "new.fault") {
      await c.say("Nevera");
      await c.say("-");
      await c.say("-");
    }
    c.clear();
    await c.say(bad);
    expect(c.texts()[0]).toContain(hint);
    expect((await c.session())?.state).toBe(state);
    expect(c.sent.length).toBe(2); // el error y la pregunta de nuevo
    expect(await c.orders()).toHaveLength(0);
  });

  it("monto, fecha y respuestas sí/no inválidos no avanzan y se corrigen", async () => {
    const c = await chat("badvals");
    await c.say("/nuevo");
    for (const a of ["Ana Torres", "3001000001", "Licuadora", "-", "-", "No prende", "-", "-"]) await c.say(a);
    expect((await c.session())?.state).toBe("new.deposit");
    await c.say("mucho");
    expect(c.texts().at(-2)).toContain("No entendí el monto");
    await c.say("30.000");
    expect((await c.session())?.state).toBe("new.depositPaid");
    await c.say("tal vez");
    expect(c.texts().at(-2)).toContain("sí o no");
    await c.say("no");
    expect((await c.session())?.state).toBe("new.needed");
    await c.say("cuando pueda");
    expect(c.texts().at(-2)).toContain("No entendí la fecha");
    await c.say("2020-01-01");
    expect(c.texts().at(-2)).toContain("anterior a hoy");
    await c.say("hoy");
    await c.say("sí");
    await c.say("sí");
    const [o] = await c.orders();
    expect(o).toMatchObject({ depositAmount: 30000, depositPaid: false });
    expect(o!.neededBy?.toISOString().slice(0, 10)).toBe(bogotaDay(new Date()));
  });

  it("sin autorización de datos no registra nada", async () => {
    const c = await chat("noconsent");
    await register(c, { consent: "no" });
    expect(c.last().text).toContain("Sin la autorización");
    expect(await c.orders()).toHaveLength(0);
    expect((await c.session())?.state).toBe("idle");
  });

  it("cancelar en la confirmación, por comando o por botón, no registra nada", async () => {
    const c = await chat("cancel");
    await register(c, { consent: "sí" }); // registra uno (A-00)
    await c.say("/nuevo");
    for (const a of ["Ana Torres", "3001000001", "Licuadora", "-", "-", "No prende", "-", "-", "-", "-", "sí"]) await c.say(a);
    expect(c.last().text).toContain("Revisa y confirma");
    await c.say("no");
    expect(c.last().text).toContain("no registré nada");
    await c.say("/nuevo");
    await c.say("Ana Torres");
    await c.say("/cancelar");
    expect((await c.session())?.state).toBe("idle");
    await c.say("/nuevo");
    await c.press("cmd:cancel");
    expect((await c.session())?.state).toBe("idle");
    expect(await c.orders()).toHaveLength(1);
  });

  it("un cliente que ya autorizó no vuelve a ser preguntado", async () => {
    const c = await chat("known");
    await register(c);
    c.clear();
    await register(c, { type: "Nevera" });
    expect(c.texts().some((t) => t.includes("aviso de privacidad"))).toBe(false);
    expect(await c.orders()).toHaveLength(2);
  });

  it("un cliente igual de otro negocio no cuenta como autorizado", async () => {
    const a = await chat("iso-a");
    await register(a);
    const b = await chat("iso-b");
    await register(b, { consent: "no" });
    expect(b.texts().some((t) => t.includes("aviso de privacidad"))).toBe(true);
    expect(await b.orders()).toHaveLength(0);
  });

  it("un botón viejo no empuja otro paso", async () => {
    const c = await chat("stale");
    await c.say("/nuevo");
    await c.say("Ana Torres");
    await c.press("w:new.brand:skip");
    expect(c.last().text).toContain("ya no aplica");
    expect((await c.session())?.state).toBe("new.phone");
    await c.press("w:new.confirm:yes");
    expect(await c.orders()).toHaveLength(0);
  });

  it("un asistente abandonado caduca a los 30 minutos", async () => {
    let now = new Date();
    const c = await chat("ttl", { now: () => now });
    await c.say("/nuevo");
    await c.say("Ana Torres");
    now = new Date(now.getTime() + 31 * 60_000);
    // el reloj del bot avanza, pero updatedAt lo pone la base: se fuerza al pasado
    await prisma.botSession.updateMany({ where: { tenantId: c.tenantId }, data: { updatedAt: new Date(now.getTime() - 31 * 60_000) } });
    await c.say("3001000001");
    expect(c.last().text).toContain("No entendí");
  });

  it("el texto de otro tipo (un comando) en medio del asistente lo reinicia sin dejar basura", async () => {
    const c = await chat("midcmd");
    await c.say("/nuevo");
    await c.say("Ana Torres");
    await c.say("/equipos");
    expect(c.last().text).toContain("No hay equipos");
    expect((await c.session())?.state).toBe("idle");
  });
});

describe("ver equipos y pasar etapas", () => {
  const mk = (tenantId: string, name = "Ana María Torres", phone = "3001000001", type = "Lavadora", neededBy?: string) =>
    createOrder(prisma, { tenantId, customer: { fullName: name, phone }, device: { type, brand: "LG", fault: "No enciende" }, neededBy });

  it("escribir un código muestra la ficha con los botones de la etapa", async () => {
    const c = await chat("card");
    await mk(c.tenantId);
    for (const t of ["A-00", "a0", "a-0", "/orden a-00"]) {
      c.clear();
      await c.say(t);
      expect(c.last().text).toContain("A-00 · Lavadora LG");
      expect(c.last().text).toContain("En revisión");
      expect(flat(c.last()).map((b) => b.data)).toEqual(expect.arrayContaining(["a:quote:A-00", "a:return:A-00", "a:deposit:A-00", "a:needed:A-00"]));
    }
  });

  it("código inexistente y el de otro negocio", async () => {
    const mine = await chat("nf-a");
    const other = await chat("nf-b");
    await mk(other.tenantId);
    await mine.say("A-00");
    expect(mine.last().text).toContain("No encuentro el equipo A-00");
    await mine.press("a:quote:A-00");
    expect(mine.last().text).toContain("No encuentro");
    expect(await prisma.quote.count({ where: { order: { tenantId: mine.tenantId } } })).toBe(0);
    await mine.say("/orden");
    expect(mine.last().text).toContain("Escribe el código");
  });

  it("ruta feliz: cotizar → aprobó → reparado → entregado, con saldo y avisos", async () => {
    const c = await chat("happy");
    const o = await mk(c.tenantId);
    await prisma.order.update({ where: { id: o.id }, data: { depositAmount: 20000, depositPaid: true } });
    await prisma.payment.create({ data: { orderId: o.id, kind: "DEPOSIT", amount: 20000 } });

    await c.press("a:quote:A-00");
    expect(c.last().text).toContain("mano de obra");
    await c.say("90 mil");
    expect(c.last().text).toContain("repuestos");
    await c.say("60.000");
    expect(c.last().text).toMatch(/Cotización v1 enviada: total \$\s150\.000/);
    expect((await c.order("A-00")).status).toBe("QUOTE_SENT");
    expect(dataOf(c.last(), "aprobó")).toBe("a:approve:A-00");

    await c.press("a:approve:A-00");
    expect((await c.order("A-00")).status).toBe("IN_REPAIR");
    expect(c.last().text).toContain("En reparación");
    await c.press("a:ready:A-00");
    expect((await c.order("A-00")).status).toBe("READY");

    await c.press("a:deliver:A-00");
    expect(c.last().text).toMatch(/Saldo por cobrar: \$\s130\.000/);
    expect((await c.order("A-00")).status).toBe("READY"); // todavía no: pidió confirmación
    await c.press("a:deliverok:A-00");
    expect((await c.order("A-00")).status).toBe("DELIVERED");
    const pays = await prisma.payment.findMany({ where: { orderId: o.id }, orderBy: { paidAt: "asc" } });
    expect(pays.map((p) => [p.kind, p.amount])).toEqual([["DEPOSIT", 20000], ["BALANCE", 130000]]);
    const templates = (await prisma.message.findMany({ where: { orderId: o.id, direction: "OUT" } })).map((m) => m.template).sort();
    expect(templates).toEqual(["delivered", "quote", "ready", "reception"].sort());

    await c.press("a:ready:A-00");
    expect(c.last().text).toContain("ya está cerrado");
  });

  it("el cliente rechazó: queda para devolver y se entrega", async () => {
    const c = await chat("rej");
    await mk(c.tenantId);
    await c.press("a:quote:A-00");
    await c.say("0");
    await c.say("200000");
    await c.press("a:reject:A-00");
    const o = await c.order("A-00");
    expect(o.status).toBe("RETURN_READY");
    expect(o.returnReason).toContain("rechazó");
    await c.press("a:deliverok:A-00");
    expect((await c.order("A-00")).status).toBe("DELIVERED");
  });

  it("devolver sin reparar pide el motivo y lo guarda", async () => {
    const c = await chat("ret");
    await mk(c.tenantId);
    await c.press("a:return:A-00");
    await c.say("x");
    expect(c.texts().at(-1)).toContain("motivo");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    await c.say("El repuesto ya no se consigue");
    const o = await c.order("A-00");
    expect(o).toMatchObject({ status: "RETURN_READY", returnReason: "El repuesto ya no se consigue" });
    expect(c.last().text).toContain("Motivo de devolución");
    expect(flat(c.last()).map((b) => b.data)).toContain("a:deliver:A-00");
  });

  it("cotización: montos inválidos se repiten, total cero se rechaza, nueva versión reemplaza la anterior", async () => {
    const c = await chat("quotes");
    const o = await mk(c.tenantId);
    await c.press("a:quote:A-00");
    await c.say("mucho");
    expect(c.texts().at(-1)).toContain("No entendí el monto");
    await c.say("0");
    await c.say("sin");
    expect(c.last().text).toContain("⚠️");
    expect(c.last().text).toContain("mayor a cero");
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(0);
    await c.press("a:quote:A-00");
    await c.say("50000");
    await c.say("0");
    await c.press("a:quote:A-00");
    await c.say("70000");
    await c.say("10000");
    const qs = await prisma.quote.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } });
    expect(qs.map((q) => [q.version, q.total, q.status])).toEqual([[1, 50000, "SUPERSEDED"], [2, 80000, "SENT"]]);
  });

  it("acciones que no corresponden a la etapa se explican y no cambian nada", async () => {
    const c = await chat("wrong");
    await mk(c.tenantId);
    await c.press("a:approve:A-00"); // sin cotización
    expect(c.last().text).toContain("⚠️");
    await c.press("a:ready:A-00"); // RECEIVED no pasa a READY
    expect(c.last().text).toContain("No se puede pasar");
    await c.press("a:deliverok:A-00");
    expect(c.last().text).toContain("No se puede pasar");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    await c.press("a:inventada:A-00");
    expect(c.last().text).toContain("ya no existe");
    await c.press("a:quote:basura");
    expect(c.last().text).toContain("ya no aplica");
  });

  it("abono: poner monto y marcarlo recibido, o pasar uno pendiente a recibido", async () => {
    const c = await chat("dep");
    const o = await mk(c.tenantId);
    await c.press("a:deposit:A-00");
    await c.say("gratis");
    expect(c.texts().at(-1)).toContain("No entendí el monto");
    await c.say("40 mil");
    await c.press("w:deposit.paid:no");
    let row = await c.order("A-00");
    expect(row).toMatchObject({ depositAmount: 40000, depositPaid: false });
    expect(dataOf(c.last(), "Abono recibido")).toBe("a:dpaid:A-00");
    await c.press("a:dpaid:A-00");
    row = await c.order("A-00");
    expect(row.depositPaid).toBe(true);
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "DEPOSIT", amount: 40000 } })).toBe(1);
    await c.press("a:deposit:A-00");
    await c.say("45000");
    await c.press("w:deposit.paid:yes");
    expect(await prisma.payment.findMany({ where: { orderId: o.id } })).toMatchObject([{ amount: 45000 }]);
  });

  it("fecha límite: poner, rechazar pasada y quitar", async () => {
    const c = await chat("needed");
    await mk(c.tenantId);
    await c.press("a:needed:A-00");
    expect(flat(c.last()).map((b) => b.data)).toContain("w:needed.date:skip");
    await c.say("pronto");
    expect(c.texts().at(-1)).toContain("No entendí la fecha");
    await c.say("hoy");
    expect(c.last().text).toContain("para hoy");
    expect((await c.order("A-00")).neededBy).not.toBeNull();
    await c.press("a:needed:A-00");
    await c.press("w:needed.date:skip");
    expect((await c.order("A-00")).neededBy).toBeNull();
  });

  it("/equipos y /urgentes: lo urgente primero; /resumen cuenta por etapa", async () => {
    const c = await chat("list");
    const today = bogotaDay(new Date());
    const far = bogotaDay(new Date(Date.now() + 20 * 86_400_000));
    await mk(c.tenantId, "Ana María Torres", "3001000001", "Lavadora"); // A-00 sin fecha
    await mk(c.tenantId, "Luis Felipe Díaz", "3001000002", "Nevera", today); // A-01 hoy
    await mk(c.tenantId, "Sara Gómez Ruiz", "3001000003", "Televisor", far); // A-02 lejos
    const ready = await mk(c.tenantId, "Pía Gómez Ruiz", "3001000004", "Plancha"); // A-03
    await prisma.order.update({ where: { id: ready.id }, data: { status: "READY" } });
    await c.say("/equipos");
    const lines = c.last().text.split("\n").filter((l) => /A-0\d/.test(l));
    expect(lines.map((l) => /A-0\d/.exec(l)![0])).toEqual(["A-01", "A-02", "A-03", "A-00"]);
    expect(lines[0]).toContain("🟠");
    expect(flat(c.last()).map((b) => b.text)).toEqual(expect.arrayContaining(["A-00", "A-01"]));
    await c.say("/urgentes");
    expect(c.last().text).toContain("A-01");
    expect(c.last().text).not.toContain("A-00");
    await c.say("/resumen");
    expect(c.last().text).toContain("En revisión: 3");
    expect(c.last().text).toContain("Listos para retirar: 1");
    expect(c.last().text).toContain("Urgentes: 1");
  });

  it("sin equipos urgentes lo dice; los entregados no aparecen en la lista", async () => {
    const c = await chat("empty");
    await c.say("/urgentes");
    expect(c.last().text).toContain("No hay equipos urgentes");
    const o = await mk(c.tenantId);
    await prisma.order.update({ where: { id: o.id }, data: { status: "DELIVERED" } });
    await c.say("/equipos");
    expect(c.last().text).toContain("No hay equipos");
    await c.say("A-00");
    expect(c.last().text).toContain("Entregado");
    expect(c.last().buttons).toHaveLength(0);
  });

  it("con un código repetido entre cerrado y activo, actúa sobre el activo", async () => {
    const c = await chat("dupe");
    const first = await mk(c.tenantId);
    await prisma.order.update({ where: { id: first.id }, data: { status: "DELIVERED" } });
    // fuerza otro equipo activo con el mismo código A-00
    const cust = await prisma.customer.findFirstOrThrow({ where: { tenantId: c.tenantId } });
    await prisma.order.create({ data: { tenantId: c.tenantId, code: "A-00", customerId: cust.id, deviceType: "Nevera", fault: "x" } });
    await c.say("A-00");
    expect(c.last().text).toContain("Nevera");
    expect(c.last().text).toContain("En revisión");
  });
});
