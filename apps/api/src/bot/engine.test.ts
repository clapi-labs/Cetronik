import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { bogotaDay } from "../services/dashboard.js";
import { createOrder } from "../services/orders.js";
import { handleTelegramUpdate, PENDING_TTL_MS } from "./engine.js";
import type { TelegramApi } from "./telegram.js";

/** Requiere la base local con migraciones. Cada prueba usa su propio negocio y su propio chat. */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let updateId = 1;
let chatSeq = 0;

async function chat(label: string, opts: { failSend?: boolean; now?: () => Date } = {}) {
  const tenantId = (await prisma.tenant.create({ data: { name: `bot-${label}-${suffix}` } })).id;
  return chatFor(tenantId, opts);
}

function chatFor(tenantId: string, opts: { failSend?: boolean; now?: () => Date } = {}) {
  const chatId = String(7_000_000_000 + ++chatSeq);
  const sent: { text: string; html: boolean }[] = [];
  const api: TelegramApi = {
    downloadFile: () => Promise.reject(new Error("sin fotos en esta prueba")),
    send: (_chat, text, o) => {
      if (opts.failSend) return Promise.reject(new Error("Telegram caído"));
      sent.push({ text, html: o?.html === true });
      return Promise.resolve();
    },
  };
  const deps = { prisma, api, now: opts.now, log: () => undefined };
  return {
    tenantId,
    chatId,
    sent,
    say: (text: string) => handleTelegramUpdate(deps, { updateId: updateId++, chatId, text, callbackData: null }, { tenantId }),
    sayRaw: (m: { text: string | null; callbackData: string | null }) => handleTelegramUpdate(deps, { updateId: updateId++, chatId, ...m }, { tenantId }),
    last: () => sent[sent.length - 1]!.text,
    order: (code: string) => prisma.order.findFirstOrThrow({ where: { tenantId, code }, include: { customer: true } }),
    orders: () => prisma.order.findMany({ where: { tenantId }, orderBy: { receivedAt: "asc" }, include: { customer: true } }),
    pending: () => prisma.botPending.count({ where: { tenantId, chatId } }),
    notices: (orderId: string) => prisma.message.findMany({ where: { orderId, direction: "OUT" }, orderBy: { createdAt: "asc" } }),
  };
}
const person = (i: number) => ({ fullName: `Cliente Prueba${"abcdefghij"[i]} Apellido`, phone: `300100${String(1000 + i)}` });
const mk = (tenantId: string, i = 0, type = "Lavadora", neededBy?: string) =>
  createOrder(prisma, { tenantId, customer: person(i), device: { type, brand: "LG", fault: "No enciende" }, neededBy });
// El formato de moneda pone un espacio duro entre «$» y el valor: se compara sin depender de espacios.
const money = (n: string) => ({ test: (t: string) => t.replace(/\s/g, "").includes(`$${n}`) }) as unknown as RegExp;

afterAll(() => prisma.$disconnect());

describe("ayuda, plantilla y comandos", () => {
  it("/start y /ayuda explican con ejemplos y sin botones", async () => {
    const c = await chat("help");
    await c.say("/start");
    await c.say("/AYUDA@cetronik_taller_bot");
    expect(c.sent).toHaveLength(2);
    expect(c.sent[0]!.text).toContain("A-11 la cotización es de 190000");
    expect(c.sent[0]!.text).toContain("/nuevo");
    expect(c.sent.every((s) => !s.html)).toBe(true);
  });
  it("/nuevo manda la explicación y la plantilla para copiar", async () => {
    const c = await chat("tpl");
    await c.say("/nuevo");
    expect(c.sent).toHaveLength(2);
    expect(c.sent[0]!.text).toContain("Copia la plantilla");
    expect(c.sent[1]).toMatchObject({ html: true });
    expect(c.sent[1]!.text).toMatch(/^<pre>Nombre:\nCelular:\n/);
    expect(c.sent[1]!.text).toContain("Autorizó datos:");
  });
  it("comando desconocido, mensaje vacío o sin texto no rompen nada", async () => {
    const c = await chat("misc");
    await c.say("/inventado");
    expect(c.last()).toContain("No conozco ese comando");
    await c.say("   ");
    await c.sayRaw({ text: null, callbackData: "a:view:A-00" }); // los botones ya no se usan
    expect(c.sent).toHaveLength(1);
  });
  it("si Telegram falla al enviar, el procesamiento no se cae ni se repite", async () => {
    const c = await chat("failsend", { failSend: true });
    await mk(c.tenantId);
    await expect(c.say("A-00 la cotización es de 100000")).resolves.toBeUndefined();
    expect(await c.pending()).toBe(1);
  });
  it("no hay listados: ningún comando de consulta", async () => {
    const c = await chat("nolist");
    for (const cmd of ["/equipos", "/urgentes", "/resumen", "/orden A-00"]) {
      await c.say(cmd);
      expect(c.last()).toContain("No conozco ese comando");
    }
  });
});

describe("cotizar con confirmación", () => {
  it("«para el equipo A-00 la cotización es de 190000»: pide confirmar y no cambia nada hasta el «sí»", async () => {
    const c = await chat("quote");
    const o = await mk(c.tenantId);
    await c.say("para el equipo A-00 la cotización es de 190000");
    expect(c.last()).toContain("nada cambia hasta que confirmes");
    expect(c.last()).toMatch(money("190.000"));
    expect(c.last()).toContain("A-00 · Lavadora LG");
    expect(c.last()).toContain("Responde SÍ");
    // todavía nada: ni cotización, ni cambio de etapa, ni aviso al cliente
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(0);
    expect((await c.notices(o.id)).map((m) => m.template)).toEqual(["reception"]);

    await c.say("sí");
    expect(c.last()).toContain("✅ A-00: cotización v1");
    expect((await c.order("A-00")).status).toBe("QUOTE_SENT");
    const q = await prisma.quote.findFirstOrThrow({ where: { orderId: o.id } });
    expect([q.total, q.laborCost, q.partsCost]).toEqual([190000, 190000, 0]);
    // recién ahora se programa el aviso al cliente, con el total
    const quoteNotice = (await c.notices(o.id)).find((m) => m.template === "quote");
    expect(quoteNotice).toBeDefined();
    expect(quoteNotice!.body).toMatch(/190\.000/);
    expect(await c.pending()).toBe(0);
  });
  it("«no» descarta: nada cambia", async () => {
    const c = await chat("quote-no");
    const o = await mk(c.tenantId);
    await c.say("A-00 cotización 80 mil");
    await c.say("no");
    expect(c.last()).toContain("descarté");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(0);
    expect(await c.pending()).toBe(0);
  });
  it("mano de obra y repuestos por separado; al cliente solo el total", async () => {
    const c = await chat("quote-split");
    const o = await mk(c.tenantId);
    await c.say("A-00 cotización mano de obra 120 mil repuestos 70 mil");
    expect(c.last()).toMatch(money("190.000"));
    expect(c.last()).toContain("mano de obra");
    await c.say("sí");
    const q = await prisma.quote.findFirstOrThrow({ where: { orderId: o.id } });
    expect([q.laborCost, q.partsCost, q.total]).toEqual([120000, 70000, 190000]);
  });
  it("una nueva cotización reemplaza a la anterior y lo avisa", async () => {
    const c = await chat("quote-v2");
    const o = await mk(c.tenantId);
    await c.say("A-00 cotización 100000");
    await c.say("sí");
    await c.say("A-00 cotización 150000");
    expect(c.last()).toContain("Reemplaza la cotización anterior");
    await c.say("sí");
    const qs = await prisma.quote.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } });
    expect(qs.map((q) => [q.version, q.total, q.status])).toEqual([[1, 100000, "SUPERSEDED"], [2, 150000, "SENT"]]);
  });
});

describe("varios equipos a la vez", () => {
  it("varias líneas en un mensaje: una sola confirmación para todo", async () => {
    const c = await chat("multi");
    for (let i = 0; i < 3; i++) await mk(c.tenantId, i);
    await c.say("A-00 cotización 100 mil\nA-01 cotización 200 mil\nA-02 cotización 50 mil");
    expect(c.last()).toContain("1)");
    expect(c.last()).toContain("3)");
    expect(await c.pending()).toBe(3);
    await c.say("sí");
    expect((await c.orders()).map((o) => o.status)).toEqual(["QUOTE_SENT", "QUOTE_SENT", "QUOTE_SENT"]);
    expect(c.last().split("\n").filter((l) => l.startsWith("✅"))).toHaveLength(3);
  });
  it("«sí A-01» confirma solo ese; el otro sigue pendiente y se puede descartar aparte", async () => {
    const c = await chat("selective");
    await mk(c.tenantId, 0);
    await mk(c.tenantId, 1);
    await c.say("A-00 cotización 100 mil\nA-01 cotización 200 mil");
    await c.say("sí A-01");
    expect((await c.order("A-01")).status).toBe("QUOTE_SENT");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    expect(await c.pending()).toBe(1);
    await c.say("no A-00");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    expect(await c.pending()).toBe(0);
  });
  it("mensajes sueltos y distintos: el «sí» confirma solo el último mensaje", async () => {
    const c = await chat("latest");
    await mk(c.tenantId, 0);
    await mk(c.tenantId, 1);
    await c.say("A-00 cotización 100 mil");
    await c.say("A-01 cotización 200 mil");
    await c.say("sí");
    expect((await c.order("A-01")).status).toBe("QUOTE_SENT");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    await c.say("sí A-00");
    expect((await c.order("A-00")).status).toBe("QUOTE_SENT");
  });
  it("una misma acción para varios equipos: «A-00 y A-01 listos»", async () => {
    const c = await chat("many-ready");
    for (let i = 0; i < 2; i++) {
      const o = await mk(c.tenantId, i);
      await prisma.order.update({ where: { id: o.id }, data: { status: "IN_REPAIR" } });
    }
    await c.say("A-00 y A-01 listos");
    await c.say("sí");
    expect((await c.orders()).map((o) => o.status)).toEqual(["READY", "READY"]);
  });
  it("mensaje mezclado: lo válido queda pendiente y lo inválido se explica", async () => {
    const c = await chat("mixed");
    await mk(c.tenantId, 0);
    await c.say("A-00 cotización 100 mil\nA-09 cotización 50 mil\nhola cómo vas\nA-00 abono 5 mil");
    expect(c.last()).toContain("1)");
    expect(c.last()).toContain("No encuentro el equipo A-09");
    expect(c.last()).toContain("código del equipo");
    expect(c.last()).toContain("recibido");
    expect(await c.pending()).toBe(1);
  });
  it("confirmaciones de negocios distintos no se mezclan", async () => {
    const a = await chat("iso-a");
    const b = await chat("iso-b");
    await mk(a.tenantId);
    await mk(b.tenantId);
    await a.say("A-00 cotización 100 mil");
    await b.say("sí");
    expect(b.last()).toContain("nada pendiente");
    expect((await a.order("A-00")).status).toBe("RECEIVED");
    await b.say("A-00 cotización 999 mil");
    await a.say("sí");
    expect((await b.order("A-00")).status).toBe("RECEIVED");
    expect((await a.order("A-00")).status).toBe("QUOTE_SENT");
  });
});

describe("etapas", () => {
  it("ruta completa con confirmación en cada paso, saldo y avisos", async () => {
    const c = await chat("flow");
    const o = await mk(c.tenantId);
    await c.say("A-00 abono 20 mil recibido");
    await c.say("sí");
    await c.say("A-00 cotización 150000");
    await c.say("sí");
    await c.say("A-00 el cliente aprobó");
    expect(c.last()).toContain("pasa a reparación");
    await c.say("sí");
    expect((await c.order("A-00")).status).toBe("IN_REPAIR");
    await c.say("A-00 listo");
    await c.say("sí");
    expect((await c.order("A-00")).status).toBe("READY");
    await c.say("A-00 entregado");
    expect(c.last()).toMatch(/Saldo por cobrar: \$\s130\.000/);
    expect((await c.order("A-00")).status).toBe("READY"); // sin confirmar no se entrega
    await c.say("sí");
    expect(c.last()).toMatch(/Saldo cobrado: \$\s130\.000/);
    expect((await c.order("A-00")).status).toBe("DELIVERED");
    const pays = await prisma.payment.findMany({ where: { orderId: o.id }, orderBy: { paidAt: "asc" } });
    expect(pays.map((p) => [p.kind, p.amount])).toEqual([["DEPOSIT", 20000], ["BALANCE", 130000]]);
    expect((await c.notices(o.id)).map((m) => m.template).sort()).toEqual(["delivered", "quote", "ready", "reception"]);
  });
  it("el cliente rechazó: queda para devolver", async () => {
    const c = await chat("reject");
    await mk(c.tenantId);
    await c.say("A-00 cotización 200 mil");
    await c.say("sí");
    await c.say("A-00 el cliente rechazó");
    await c.say("sí");
    const o = await c.order("A-00");
    expect(o.status).toBe("RETURN_READY");
    expect(o.returnReason).toContain("rechaz");
  });
  it("devolver sin reparar guarda el motivo", async () => {
    const c = await chat("return");
    await mk(c.tenantId);
    await c.say("A-00 devolver sin reparar, el repuesto no se consigue");
    expect(c.last()).toContain("el repuesto no se consigue");
    await c.say("sí");
    expect(await c.order("A-00")).toMatchObject({ status: "RETURN_READY", returnReason: "el repuesto no se consigue" });
  });
  it("abono: fija el monto (no suma) y marca recibido", async () => {
    const c = await chat("deposit");
    const o = await mk(c.tenantId);
    await c.say("A-00 abono 40 mil pendiente");
    await c.say("sí");
    expect(await c.order("A-00")).toMatchObject({ depositAmount: 40000, depositPaid: false });
    await c.say("A-00 abono recibido");
    expect(c.last()).toMatch(money("40.000"));
    await c.say("sí");
    expect(await prisma.payment.findMany({ where: { orderId: o.id } })).toMatchObject([{ kind: "DEPOSIT", amount: 40000 }]);
    await c.say("A-00 abono 45000 recibido");
    await c.say("sí");
    expect(await prisma.payment.findMany({ where: { orderId: o.id } })).toMatchObject([{ amount: 45000 }]);
  });
  it("fecha límite: poner y quitar", async () => {
    const c = await chat("needed");
    await mk(c.tenantId);
    await c.say("A-00 lo necesita para hoy");
    expect(c.last()).toContain("hoy");
    await c.say("sí");
    expect((await c.order("A-00")).neededBy?.toISOString().slice(0, 10)).toBe(bogotaDay(new Date()));
    await c.say("A-00 quitar fecha límite");
    await c.say("sí");
    expect((await c.order("A-00")).neededBy).toBeNull();
  });
  it("etapas que no corresponden se rechazan ANTES de pedir confirmación", async () => {
    const c = await chat("wrong");
    await mk(c.tenantId);
    for (const [text, hint] of [
      ["A-00 el cliente aprobó", "no tiene una cotización esperando"],
      ["A-00 listo", "solo un equipo en reparación"],
      ["A-00 entregado", "solo un equipo listo"],
    ] as const) {
      await c.say(text);
      expect(c.last()).toContain(hint);
      expect(await c.pending()).toBe(0);
    }
    await c.say("A-00 cotización 0");
    expect(await c.pending()).toBe(0);
  });
  it("un equipo cerrado no se toca", async () => {
    const c = await chat("closed");
    const o = await mk(c.tenantId);
    await prisma.order.update({ where: { id: o.id }, data: { status: "DELIVERED" } });
    await c.say("A-00 cotización 100 mil");
    expect(c.last()).toContain("ya está cerrado");
    expect(await c.pending()).toBe(0);
  });
  it("código inexistente o de otro negocio", async () => {
    const mine = await chat("nf-a");
    const other = await chat("nf-b");
    await mk(other.tenantId);
    await mine.say("A-00 listo");
    expect(mine.last()).toContain("No encuentro el equipo A-00");
  });
  it("si entre la petición y el «sí» la etapa cambió, se avisa y no se hace", async () => {
    const c = await chat("race");
    const o = await mk(c.tenantId);
    await c.say("A-00 cotización 100 mil");
    await prisma.order.update({ where: { id: o.id }, data: { status: "DELIVERED" } });
    await c.say("sí");
    expect(c.last()).toContain("⚠️");
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(0);
  });
});

describe("confirmaciones", () => {
  it("«sí» sin nada pendiente", async () => {
    const c = await chat("nopending");
    await c.say("sí");
    expect(c.last()).toContain("nada pendiente");
    await c.say("no");
    expect(c.last()).toContain("nada pendiente");
  });
  it("dos «sí» seguidos ejecutan una sola vez", async () => {
    const c = await chat("double");
    const o = await mk(c.tenantId);
    await c.say("A-00 cotización 100 mil");
    await Promise.all([c.say("sí"), c.say("sí")]);
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(1);
  });
  it.each(["sí", "Sí", "SI", "si.", "ok", "dale", "confirmo", "confirmado", "Sí!"])("%s confirma", async (word) => {
    const c = await chat(`yes-${word.length}`);
    await mk(c.tenantId);
    await c.say("A-00 cotización 100 mil");
    await c.say(word);
    expect((await c.order("A-00")).status).toBe("QUOTE_SENT");
  });
  it.each(["no", "No", "n", "cancelar", "descartar"])("%s descarta", async (word) => {
    const c = await chat(`no-${word}`);
    await mk(c.tenantId);
    await c.say("A-00 cotización 100 mil");
    await c.say(word);
    expect((await c.order("A-00")).status).toBe("RECEIVED");
    expect(await c.pending()).toBe(0);
  });
  it("lo pendiente caduca a los 30 minutos", async () => {
    let now = new Date();
    const c = await chat("ttl", { now: () => now });
    await mk(c.tenantId);
    await c.say("A-00 cotización 100 mil");
    await prisma.botPending.updateMany({ where: { tenantId: c.tenantId }, data: { createdAt: new Date(now.getTime() - PENDING_TTL_MS - 1000) } });
    now = new Date(now.getTime() + 1000);
    await c.say("sí");
    expect(c.last()).toContain("nada pendiente");
    expect((await c.order("A-00")).status).toBe("RECEIVED");
  });
  it("/cancelar descarta todo lo pendiente", async () => {
    const c = await chat("cancel");
    await mk(c.tenantId, 0);
    await mk(c.tenantId, 1);
    await c.say("A-00 cotización 100 mil");
    await c.say("A-01 cotización 100 mil");
    await c.say("/cancelar");
    expect(await c.pending()).toBe(0);
    await c.say("/cancelar");
    expect(c.last()).toContain("No había nada pendiente");
  });
  it("«sí A-05» sin nada de ese equipo pendiente", async () => {
    const c = await chat("nocode");
    await mk(c.tenantId);
    await c.say("A-00 cotización 100 mil");
    await c.say("sí A-05");
    expect(c.last()).toContain("nada pendiente de A-05");
    expect(await c.pending()).toBe(1);
  });
});

describe("registrar equipos con la plantilla", () => {
  const tpl = (over: Record<string, string> = {}) => {
    const f = { Nombre: "María Fernanda Gómez", Celular: "300 123 4567", Equipo: "Lavadora", Marca: "Samsung", Modelo: "WA90", Falla: "No centrifuga", Accesorios: "", "Lo trae": "", Abono: "", "Para cuándo": "", "Autorizó datos": "sí", ...over };
    return Object.entries(f).map(([k, v]) => `${k}: ${v}`).join("\n");
  };

  it("al registrar un equipo urgente avisa que sale en el resumen de la mañana; uno sin prisa, no", async () => {
    const c = await chat("regurg");
    await c.say(tpl({ "Para cuándo": "hoy" }));
    await c.say("sí");
    expect(c.last()).toContain("⏰ Urgente");
    expect(c.last()).toContain("resumen de cada mañana");
    await c.say(tpl({}));
    await c.say("sí");
    expect(c.last()).toContain("✅ Equipo registrado");
    expect(c.last()).not.toContain("Urgente");
  });

  it("un mensaje registra el equipo, pide confirmación y solo entonces crea la orden y programa el aviso", async () => {
    const c = await chat("reg");
    await c.say(tpl({ "Lo trae": "Pedro Ruiz 310 987 6543", Abono: "50 mil recibido", "Para cuándo": "mañana" }));
    expect(c.last()).toContain("nada se registra hasta que confirmes");
    expect(c.last()).toContain("María Fernanda Gómez");
    expect(c.last()).toContain("Pedro Ruiz");
    expect(c.last()).toMatch(money("50.000"));
    expect(await c.orders()).toHaveLength(0);

    await c.say("sí");
    expect(c.last()).toContain("✅ Equipo registrado: A-00");
    const [o] = await c.orders();
    expect(o).toMatchObject({ code: "A-00", status: "RECEIVED", brand: "Samsung", model: "WA90", depositAmount: 50000, depositPaid: true, deliveredByName: "Pedro Ruiz" });
    expect(o!.customer.consentChannel).toBe("VERBAL_LOCAL");
    expect((await c.notices(o!.id)).map((m) => m.template)).toEqual(["reception"]);
    expect(await prisma.payment.count({ where: { orderId: o!.id, kind: "DEPOSIT" } })).toBe(1);
  });

  it("varios equipos en un solo mensaje, con un solo «sí»", async () => {
    const c = await chat("reg-many");
    const msg = [tpl(), tpl({ Nombre: "Luis Díaz", Celular: "3001000002", Equipo: "Nevera", Falla: "No enfría" }), tpl({ Nombre: "Sara Gómez Ruiz", Celular: "3205551122", Equipo: "Televisor", Falla: "No enciende" })].join("\n\n");
    await c.say(msg);
    expect(await c.pending()).toBe(3);
    await c.say("sí");
    expect((await c.orders()).map((o) => [o.code, o.deviceType])).toEqual([["A-00", "Lavadora"], ["A-01", "Nevera"], ["A-02", "Televisor"]]);
  });

  it("registros con errores se explican y los buenos igual quedan pendientes", async () => {
    const c = await chat("reg-partial");
    await c.say([tpl(), tpl({ Nombre: "Ana", Celular: "123", Falla: "" })].join("\n\n"));
    expect(c.last()).toContain("1)");
    expect(c.last()).toContain("Registro 2");
    expect(c.last()).toContain("Nombre: escribe nombre y apellido");
    expect(c.last()).toContain("Celular");
    expect(c.last()).toContain("Falla");
    expect(await c.pending()).toBe(1);
  });

  it("sin autorización de datos no se registra", async () => {
    const c = await chat("reg-consent");
    await c.say(tpl({ "Autorizó datos": "no" }));
    expect(c.last()).toContain("Ley 1581");
    expect(await c.pending()).toBe(0);
    await c.say(tpl({ "Autorizó datos": "" }));
    expect(c.last()).toContain("Autorizó datos: falta");
    expect(await c.pending()).toBe(0);
    expect(await c.orders()).toHaveLength(0);
  });

  it("un cliente que ya autorizó no necesita volver a decirlo", async () => {
    const c = await chat("reg-known");
    await c.say(tpl());
    await c.say("sí");
    await c.say(tpl({ Equipo: "Nevera", "Autorizó datos": "" }));
    expect(c.last()).toContain("nada se registra hasta que confirmes");
    await c.say("sí");
    expect((await c.orders()).map((o) => o.code)).toEqual(["A-00", "A-01"]);
  });

  it("un cliente igual de otro negocio no cuenta como autorizado", async () => {
    const a = await chat("reg-iso-a");
    await a.say(tpl());
    await a.say("sí");
    const b = await chat("reg-iso-b");
    await b.say(tpl({ "Autorizó datos": "" }));
    expect(b.last()).toContain("Autorizó datos: falta");
  });

  it("claves que no están en la plantilla se avisan", async () => {
    const c = await chat("reg-unknown");
    await c.say(tpl({ Color: "azul" }));
    expect(c.last()).toContain("No reconozco: «Color»");
    expect(c.last()).toContain("nada se registra hasta que confirmes"); // el resto sí queda pendiente
  });

  it("abono sin estado o fecha pasada se rechazan", async () => {
    const c = await chat("reg-bad");
    await c.say(tpl({ Abono: "50 mil" }));
    expect(c.last()).toContain("recibido");
    await c.say(tpl({ "Para cuándo": "2020-01-01" }));
    expect(c.last()).toContain("anterior a hoy");
    expect(await c.pending()).toBe(0);
  });

  it("«no» descarta el registro y no crea nada", async () => {
    const c = await chat("reg-no");
    await c.say(tpl());
    await c.say("no");
    expect(await c.orders()).toHaveLength(0);
    expect(await prisma.customer.count({ where: { tenantId: c.tenantId } })).toBe(0);
  });
});
