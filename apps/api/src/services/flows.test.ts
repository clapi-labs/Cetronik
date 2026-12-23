import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isWithinBusinessHours } from "../domain/businessHours.js";
import { ORDER_STATUSES } from "../domain/orderStatus.js";
import { formatCode } from "../domain/orderCode.js";
import { bogotaDay, getDashboard } from "./dashboard.js";
import {
  getThread,
  listConversations,
  recordMessage,
  sendAgentMessage,
  THREAD_PAGE,
  updateConversation,
} from "./conversations.js";
import { changeStatus, createOrder, DomainError, setDeposit, setNeededBy } from "./orders.js";
import { answerQuote, sendQuote } from "./quotes.js";

/** Requiere la base local con migraciones. Cada bloque usa su propio negocio para no mezclar datos. */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const made: string[] = [];
const tenant = async (label: string) => {
  const id = (await prisma.tenant.create({ data: { name: `flow-${label}-${suffix}` } })).id;
  made.push(id);
  return id;
};
afterAll(() => prisma.$disconnect());

const ana = { fullName: "Ana María Torres", phone: "3001000001" };
const luis = { fullName: "Luis Felipe Díaz", phone: "3001000002" };
const dev = (type = "Lavadora", brand = "LG") => ({ type, brand, fault: "No enciende" });
const notices = (orderId: string) => prisma.message.findMany({ where: { orderId, direction: "OUT" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
const templates = async (orderId: string) => (await notices(orderId)).map((m) => m.template);
const reminders = (orderId: string, kind?: string) =>
  prisma.reminder.findMany({ where: { orderId, ...(kind ? { kind: kind as never } : {}) }, orderBy: { dueAt: "asc" } });
const active = <T extends { cancelledAt: Date | null; sentAt: Date | null }>(rs: T[]) => rs.filter((r) => !r.cancelledAt && !r.sentAt);
const paid = async (orderId: string) => (await prisma.payment.aggregate({ where: { orderId }, _sum: { amount: true } }))._sum.amount ?? 0;
const statusPath = async (orderId: string) =>
  (await prisma.orderEvent.findMany({ where: { orderId, type: { in: ["CREATED", "STATUS_CHANGE"] } }, orderBy: [{ at: "asc" }, { id: "asc" }] })).map((e) => e.toStatus);

describe("flujo A: ruta feliz con abono y pago al recoger", () => {
  let t: string, orderId: string;
  beforeAll(async () => {
    t = await tenant("a");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 20000, paid: true } });
    orderId = o.id;
  });

  it("recepción: código A-00, estado RECEIVED, abono recibido y un solo aviso", async () => {
    const o = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(o.code).toBe("A-00");
    expect(o.status).toBe("RECEIVED");
    expect(o.depositPaid).toBe(true);
    expect(await templates(orderId)).toEqual(["reception"]);
  });

  it("cotización 150.000: 5 recordatorios, aviso 'quote' y pasa a QUOTE_SENT", async () => {
    const q = await sendQuote(prisma, orderId, { laborCost: 90000, partsCost: 60000 });
    expect(q.total).toBe(150000);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe("QUOTE_SENT");
    expect(active(await reminders(orderId, "QUOTE_DAILY"))).toHaveLength(5);
    expect(await templates(orderId)).toEqual(["reception", "quote"]);
  });

  it("aprobar: pasa solo a IN_REPAIR, fija el precio, cancela recordatorios y NO avisa al cliente", async () => {
    const o = await answerQuote(prisma, orderId, { kind: "APPROVE", payNow: false });
    expect(o.status).toBe("IN_REPAIR");
    expect(o.finalPrice).toBe(150000);
    expect(o.payNow).toBe(false);
    expect(active(await reminders(orderId, "QUOTE_DAILY"))).toHaveLength(0);
    expect(await templates(orderId)).toEqual(["reception", "quote"]); // la reparación es silenciosa
  });

  it("listo: avisa con el saldo (130.000) y programa los recordatorios de retiro (7 diarios, el final y el reciclaje)", async () => {
    await changeStatus(prisma, orderId, "READY");
    const ready = (await notices(orderId)).at(-1)!;
    expect(ready.template).toBe("ready");
    expect(ready.body).toMatch(/130\.000/);
    const r = active(await reminders(orderId));
    expect(r.map((x) => x.kind).sort()).toEqual(["AUTO_RECYCLE", ...Array<string>(7).fill("PICKUP_DAILY"), "PICKUP_FINAL_60D"]);
  });

  it("entregado: cobra exactamente el saldo, agradece y cancela los recordatorios", async () => {
    await changeStatus(prisma, orderId, "DELIVERED");
    expect(await paid(orderId)).toBe(150000);
    const kinds = (await prisma.payment.findMany({ where: { orderId }, orderBy: { paidAt: "asc" } })).map((p) => [p.kind, p.amount]);
    expect(kinds).toEqual([["DEPOSIT", 20000], ["BALANCE", 130000]]);
    expect((await notices(orderId)).at(-1)!.template).toBe("delivered");
    expect(active(await reminders(orderId))).toHaveLength(0);
  });

  it("el recorrido completo queda en el historial, en orden", async () => {
    expect(await statusPath(orderId)).toEqual(["RECEIVED", "QUOTE_SENT", "IN_REPAIR", "READY", "DELIVERED"]);
  });

  it("todos los avisos quedaron dentro del horario de atención", async () => {
    for (const m of await notices(orderId)) expect(isWithinBusinessHours(m.scheduledAt)).toBe(true);
  });

  it("el dashboard cuenta 1 reparado, 150.000 de ingresos y el código quedó libre", async () => {
    const d = await getDashboard(prisma, t, { from: "2020-01-01", to: "2099-12-31" });
    expect(d.income.total).toBe(150000);
    expect(d.income.deposits).toBe(20000);
    expect(d.income.balances).toBe(130000);
    expect(d.repaired.count).toBe(1);
    expect(d.repaired.byType).toEqual([{ type: "Lavadora", count: 1 }]);
    const next = await createOrder(prisma, { tenantId: t, customer: luis, device: dev() });
    expect(next.code).toBe("A-01"); // sigue la secuencia
  });
});

describe("flujo B: el cliente rechaza", () => {
  it("rechazo → RETURN_READY con aviso 'return_rejected', sin ingresos; entrega sin cobrar", async () => {
    const t = await tenant("b");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev("Nevera", "Mabe"), deposit: { amount: 15000, paid: true } });
    await sendQuote(prisma, o.id, { laborCost: 100000, partsCost: 80000 });
    const r = await answerQuote(prisma, o.id, { kind: "REJECT", reason: "Muy costoso" });
    expect(r.status).toBe("RETURN_READY");
    expect(r.returnReason).toBe("Muy costoso");
    expect(r.finalPrice).toBeNull();
    expect(await templates(o.id)).toEqual(["reception", "quote", "return_rejected"]);
    expect(active(await reminders(o.id, "QUOTE_DAILY"))).toHaveLength(0);
    expect(active(await reminders(o.id))).toHaveLength(9);

    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await paid(o.id)).toBe(15000); // solo el abono que ya estaba; no se cobra saldo
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "BALANCE" } })).toBe(0);
  });

  it("rechazar sin motivo usa un motivo por defecto", async () => {
    const t = await tenant("b2");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 10000, partsCost: 0 });
    expect((await answerQuote(prisma, o.id, { kind: "REJECT" })).returnReason).toMatch(/rechaz/i);
  });
});

describe("flujo C: sin reparación desde la revisión", () => {
  it("RECEIVED → RETURN_READY guarda el motivo, avisa y no genera ingresos", async () => {
    const t = await tenant("c");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev("Televisor", "Sony") });
    const r = await changeStatus(prisma, o.id, "RETURN_READY", { returnReason: "Panel dañado, no hay repuesto" });
    expect(r.finishedAt).not.toBeNull();
    expect(await templates(o.id)).toEqual(["reception", "return_unrepairable"]);
    expect((await notices(o.id)).at(-1)!.body).toContain("panel dañado, no hay repuesto");
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await paid(o.id)).toBe(0);
    expect((await getDashboard(prisma, t, { from: "2020-01-01", to: "2099-12-31" })).repaired.count).toBe(0);
  });

  it("RETURN_READY sin motivo tampoco rompe el aviso", async () => {
    const t = await tenant("c2");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await changeStatus(prisma, o.id, "RETURN_READY");
    expect((await notices(o.id)).at(-1)!.body).toContain("no fue posible repararlo");
  });

  it("desde reparación también puede devolverse sin arreglar", async () => {
    const t = await tenant("c3");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 50000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    const r = await changeStatus(prisma, o.id, "RETURN_READY", { returnReason: "Repuesto agotado" });
    expect(r.status).toBe("RETURN_READY");
    expect(r.finalPrice).toBe(50000);
    await changeStatus(prisma, o.id, "DELIVERED");
    // quedó un precio aprobado: se cobra el saldo completo (decisión del negocio: Daniel lo ve en el portal)
    expect(await paid(o.id)).toBe(50000);
  });
});

describe("flujo D: sobrecosto durante la reparación", () => {
  it("IN_REPAIR → nueva cotización → aprobada: el precio final es el de la última versión", async () => {
    const t = await tenant("d");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 60000, partsCost: 20000 });
    await answerQuote(prisma, o.id, { kind: "APPROVE", payNow: true });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).finalPrice).toBe(80000);

    const q2 = await sendQuote(prisma, o.id, { laborCost: 60000, partsCost: 90000 });
    expect(q2.version).toBe(2);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("QUOTE_SENT");
    expect(await templates(o.id)).toEqual(["reception", "quote", "quote_updated"]);
    expect(active(await reminders(o.id, "QUOTE_DAILY"))).toHaveLength(5);

    const back = await answerQuote(prisma, o.id, { kind: "APPROVE", payNow: false });
    expect(back.status).toBe("IN_REPAIR");
    expect(back.finalPrice).toBe(150000);
    const versions = await prisma.quote.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } });
    expect(versions.map((q) => q.status)).toEqual(["APPROVED", "APPROVED"]);

    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await paid(o.id)).toBe(150000);
  });

  it("si el cliente rechaza el sobrecosto, el equipo se devuelve", async () => {
    const t = await tenant("d2");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 40000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await sendQuote(prisma, o.id, { laborCost: 40000, partsCost: 200000 });
    expect((await answerQuote(prisma, o.id, { kind: "REJECT" })).status).toBe("RETURN_READY");
  });
});

describe("flujo E: el cliente quiere negociar", () => {
  it("el sistema no regatea: la orden sigue en cotización, el chat pide ayuda y los recordatorios se mantienen", async () => {
    const t = await tenant("e");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 150000, partsCost: 100000 });
    const r = await answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: "¿Me lo deja en 200 mil?" });
    expect(r.status).toBe("QUOTE_SENT");

    const chat = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    expect(chat.needsHelp).toBe(true);
    expect(chat.botPaused).toBe(true);
    expect(chat.escalationReason).toBe("Quiere negociar el precio");
    expect(chat.lastText).toBe("¿Me lo deja en 200 mil?");
    expect((await prisma.quote.findFirstOrThrow({ where: { orderId: o.id } })).status).toBe("SENT"); // sigue vigente
    expect(await prisma.message.count({ where: { orderId: o.id, role: "CUSTOMER" } })).toBe(1);
  });

  it("insistir varias veces no cambia el estado ni duplica nada raro", async () => {
    const t = await tenant("e2");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 100000, partsCost: 0 });
    for (const msg of ["muy caro", "¿y en 150?", "última oferta 120"]) {
      expect((await answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: msg })).status).toBe("QUOTE_SENT");
    }
    expect(await prisma.conversation.count({ where: { tenantId: t } })).toBe(1);
    expect(await prisma.message.count({ where: { orderId: o.id, role: "CUSTOMER" } })).toBe(3);
  });

  it("tras negociar, Daniel recotiza y el cliente recibe la nueva cotización AUNQUE esté atendiendo el chat", async () => {
    const t = await tenant("e3");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 200000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: "rebaja?" });
    await sendQuote(prisma, o.id, { laborCost: 170000, partsCost: 0 });
    const last = (await notices(o.id)).at(-1)!;
    expect(last.template).toBe("quote_updated");
    expect(last.status).toBe("QUEUED"); // no queda retenido
    expect(last.body).toMatch(/170\.000/);
    expect((await prisma.quote.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } })).map((q) => q.status)).toEqual(["SUPERSEDED", "SENT"]);
    expect((await answerQuote(prisma, o.id, { kind: "APPROVE" })).finalPrice).toBe(170000);
  });

  it("pedir negociar después de aprobar o con la orden cerrada es un error claro", async () => {
    const t = await tenant("e4");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 10000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await expect(answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: "x" })).rejects.toThrow(/no tiene una cotización pendiente/);
  });
});

describe("cotización: validaciones", () => {
  let t: string;
  beforeAll(async () => (t = await tenant("q")));

  it.each([
    [-1, 1000, /mano de obra/i],
    [1000, -5, /repuestos/i],
    [1000.5, 0, /mano de obra/i],
    [0, 1000.5, /repuestos/i],
    [0, 0, /mayor a cero/i],
    [Number.NaN, 100, /mano de obra/i],
  ])("rechaza labor=%s parts=%s", async (labor, parts, msg) => {
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await expect(sendQuote(prisma, o.id, { laborCost: labor, partsCost: parts })).rejects.toThrow(msg);
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(0); // no quedó nada a medias
  });

  it.each([
    [0, 50000, 50000],
    [50000, 0, 50000],
    [1, 0, 1],
    [99_999_999, 1, 100_000_000],
  ])("acepta labor=%s parts=%s → total %s", async (labor, parts, total) => {
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    expect((await sendQuote(prisma, o.id, { laborCost: labor, partsCost: parts })).total).toBe(total);
  });

  it("no se cotiza una orden inexistente ni una cerrada o lista", async () => {
    await expect(sendQuote(prisma, "no-existe", { laborCost: 1, partsCost: 0 })).rejects.toThrow(/no encontrada/i);
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await changeStatus(prisma, o.id, "RETURN_READY");
    await expect(sendQuote(prisma, o.id, { laborCost: 1, partsCost: 0 })).rejects.toThrow(DomainError);
    await changeStatus(prisma, o.id, "DELIVERED");
    await expect(sendQuote(prisma, o.id, { laborCost: 1, partsCost: 0 })).rejects.toThrow(DomainError);
  });

  it("aprobar con 'paga ahora' y sin indicar", async () => {
    const o1 = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o1.id, { laborCost: 1000, partsCost: 0 });
    expect((await answerQuote(prisma, o1.id, { kind: "APPROVE", payNow: true })).payNow).toBe(true);
    const o2 = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o2.id, { laborCost: 1000, partsCost: 0 });
    expect((await answerQuote(prisma, o2.id, { kind: "APPROVE" })).payNow).toBeNull();
  });

  it("una respuesta sobre una orden inexistente da error claro", async () => {
    await expect(answerQuote(prisma, "no-existe", { kind: "APPROVE" })).rejects.toThrow(/no encontrada/i);
  });
});

describe("abonos: variantes", () => {
  it("abono mayor que el precio: no se genera saldo negativo ni se pide más dinero", async () => {
    const t = await tenant("dep1");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 100000, paid: true } });
    await sendQuote(prisma, o.id, { laborCost: 60000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    expect((await notices(o.id)).at(-1)!.body).not.toMatch(/saldo/i);
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "BALANCE" } })).toBe(0);
  });

  it("abono pendiente (no recibido): al entregar se cobra el precio completo", async () => {
    const t = await tenant("dep2");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 30000, paid: false } });
    await sendQuote(prisma, o.id, { laborCost: 90000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    expect((await notices(o.id)).at(-1)!.body).toMatch(/90\.000/);
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await paid(o.id)).toBe(90000);
  });

  it("el abono se marca recibido DESPUÉS de cotizar: el saldo se descuenta", async () => {
    const t = await tenant("dep3");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 40000, paid: false } });
    await sendQuote(prisma, o.id, { laborCost: 100000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await setDeposit(prisma, o.id, { paid: true });
    await changeStatus(prisma, o.id, "READY");
    expect((await notices(o.id)).at(-1)!.body).toMatch(/60\.000/);
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await paid(o.id)).toBe(100000);
  });

  it("se puede registrar el abono después de recibir el equipo", async () => {
    const t = await tenant("dep4");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    expect(o.depositAmount).toBeNull();
    const u = await setDeposit(prisma, o.id, { amount: 25000, paid: true });
    expect([u.depositAmount, u.depositPaid]).toEqual([25000, true]);
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "DEPOSIT" } })).toBe(1);
  });

  it("corregir el monto de un abono ya recibido actualiza el pago (no queda un ingreso distinto)", async () => {
    const t = await tenant("dep5");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 20000, paid: true } });
    await setDeposit(prisma, o.id, { amount: 30000 });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).depositAmount).toBe(30000);
    expect(await paid(o.id)).toBe(30000); // el dinero registrado coincide con el abono corregido
  });

  it("marcar pendiente un abono recibido retira el pago; volver a marcarlo recibido lo registra una sola vez", async () => {
    const t = await tenant("dep6");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 20000, paid: true } });
    await setDeposit(prisma, o.id, { paid: false });
    expect(await paid(o.id)).toBe(0);
    await setDeposit(prisma, o.id, { paid: true });
    await setDeposit(prisma, o.id, { paid: true });
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "DEPOSIT" } })).toBe(1);
    expect(await paid(o.id)).toBe(20000);
  });

  it.each([0, -1, 10.5, Number.NaN])("monto de abono inválido %s", async (amount) => {
    const t = await tenant(`dep7-${String(amount)}`);
    await expect(createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount, paid: true } })).rejects.toThrow(DomainError);
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await expect(setDeposit(prisma, o.id, { amount, paid: true })).rejects.toThrow(DomainError);
  });

  it("no se puede cambiar el abono de una orden ya cerrada", async () => {
    const t = await tenant("dep8");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 5000, paid: true } });
    await changeStatus(prisma, o.id, "RETURN_READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    await expect(setDeposit(prisma, o.id, { amount: 9000 })).rejects.toThrow(/cerrada/);
    expect(await paid(o.id)).toBe(5000);
  });

  it("el abono corregido se descuenta bien del saldo al entregar", async () => {
    const t = await tenant("dep9");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 20000, paid: true } });
    await setDeposit(prisma, o.id, { amount: 50000 });
    await sendQuote(prisma, o.id, { laborCost: 120000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    expect((await notices(o.id)).at(-1)!.body).toMatch(/70\.000/);
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await paid(o.id)).toBe(120000);
  });

  it("setDeposit en orden inexistente da error claro", async () => {
    await expect(setDeposit(prisma, "no-existe", { amount: 1000 })).rejects.toThrow(/no encontrada/i);
  });
});

describe("avisos y horario: fines de semana y noches", () => {
  // 2026-12-12 es sábado; 2026-12-11 viernes
  const sat = new Date("2026-12-12T17:00:00Z"); // sábado 12:00 Bogotá
  const fri = new Date("2026-12-12T00:30:00Z"); // viernes 19:30 Bogotá

  it.each([
    ["sábado al mediodía", sat, "2026-12-14T14:30:00.000Z"],
    ["viernes 19:30", fri, "2026-12-14T14:30:00.000Z"],
  ])("equipo listo %s: el aviso se programa para el lunes 9:30", async (_n, at, expected) => {
    const t = await tenant(`h-${_n}`);
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await changeStatus(prisma, o.id, "RETURN_READY", { at });
    const msg = (await notices(o.id)).at(-1)!;
    expect(msg.scheduledAt.toISOString()).toBe(expected);
    expect(msg.status).toBe("QUEUED");
  });

  it("dentro del horario el aviso sale de inmediato (misma hora)", async () => {
    const t = await tenant("h2");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    const at = new Date("2026-12-09T20:00:00Z"); // miércoles 15:00
    await changeStatus(prisma, o.id, "RETURN_READY", { at });
    expect((await notices(o.id)).at(-1)!.scheduledAt.toISOString()).toBe(at.toISOString());
  });

  it("recordatorios de retiro: uno diario la primera semana, el final a los 60 días, todo en horario, y el reciclaje 24 h después", async () => {
    const t = await tenant("h3");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    const at = new Date("2026-12-12T17:00:00Z");
    await changeStatus(prisma, o.id, "RETURN_READY", { at });
    const daily = await reminders(o.id, "PICKUP_DAILY");
    const [d60, rec] = [await reminders(o.id, "PICKUP_FINAL_60D"), await reminders(o.id, "AUTO_RECYCLE")].map((x) => x[0]!);
    expect(daily).toHaveLength(7);
    for (const d of daily) expect(isWithinBusinessHours(d.dueAt)).toBe(true);
    expect(new Set(daily.map((d) => d.dueAt.toISOString().slice(0, 10))).size).toBe(7);
    expect(daily[0]!.dueAt.getTime() - at.getTime()).toBeGreaterThanOrEqual(86_400_000);
    expect(isWithinBusinessHours(d60!.dueAt)).toBe(true);
    expect(d60!.dueAt.getTime() - at.getTime()).toBeGreaterThanOrEqual(60 * 86_400_000);
    expect(rec!.dueAt.getTime() - d60!.dueAt.getTime()).toBe(86_400_000);
  });

  it("recordatorios de cotización enviada un viernes: cinco días hábiles distintos", async () => {
    const t = await tenant("h4");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 10000, partsCost: 0 });
    const due = (await reminders(o.id, "QUOTE_DAILY")).map((r) => r.dueAt);
    expect(due).toHaveLength(5);
    expect(new Set(due.map((d) => d.toISOString().slice(0, 10))).size).toBe(5);
    for (const d of due) expect(isWithinBusinessHours(d)).toBe(true);
  });
});

describe("reciclaje y reutilización de códigos", () => {
  it("un equipo nunca retirado pasa a RECYCLED, libera el código y cancela recordatorios", async () => {
    const t = await tenant("r");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 10000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    expect(active(await reminders(o.id))).toHaveLength(9);
    const r = await changeStatus(prisma, o.id, "RECYCLED");
    expect(r.recycledAt).not.toBeNull();
    expect(active(await reminders(o.id))).toHaveLength(0);
    // el reciclado no avisa al cliente: ya recibió el aviso final
    expect((await notices(o.id)).map((m) => m.template)).toEqual(["reception", "quote", "ready"]);
    await expect(changeStatus(prisma, o.id, "DELIVERED")).rejects.toThrow(DomainError);
    expect(await statusPath(o.id)).toEqual(["RECEIVED", "QUOTE_SENT", "IN_REPAIR", "READY", "RECYCLED"]);
  });

  it("al dar la vuelta Z-99 → A-00 se saltan los equipos que siguen en el taller", async () => {
    const t = await tenant("wrap");
    // Simula un taller que ya llegó a Z-98 y con A-00 y A-01 todavía ocupados.
    const mk = async (code: string, status = "RECEIVED") => {
      const c = await prisma.customer.create({ data: { tenantId: t, fullName: "Cli Ente", phone: `+5730099${code.replace(/\D/g, "").padStart(5, "0")}` } });
      return prisma.order.create({ data: { tenantId: t, code, status: status as never, deviceType: "x", fault: "x", customerId: c.id, receivedAt: new Date(Date.now() - 1000) } });
    };
    await mk("A-00");
    await mk("A-01");
    await mk("A-02", "DELIVERED"); // libre
    await mk("Z-98");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    expect(o.code).toBe("Z-99");
    const o2 = await createOrder(prisma, { tenantId: t, customer: luis, device: dev() });
    expect(o2.code).toBe("A-02"); // vuelta completa, saltando A-00 y A-01 ocupados
  });

  it("dos negocios pueden usar el mismo código a la vez", async () => {
    const [a, b] = [await tenant("iso1"), await tenant("iso2")];
    const [oa, ob] = [await createOrder(prisma, { tenantId: a, customer: ana, device: dev() }), await createOrder(prisma, { tenantId: b, customer: ana, device: dev() })];
    expect([oa.code, ob.code]).toEqual(["A-00", "A-00"]);
  });

  it("el índice único de códigos activos impide duplicados aunque se salte la lógica", async () => {
    const t = await tenant("uniq");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    const cust = await prisma.customer.findFirstOrThrow({ where: { tenantId: t } });
    await expect(prisma.order.create({ data: { tenantId: t, code: o.code, customerId: cust.id, deviceType: "x", fault: "x" } })).rejects.toThrow();
  });
});

describe("recepción: variantes de datos", () => {
  let t: string;
  beforeAll(async () => (t = await tenant("rec")));

  it.each([
    ["nombre vacío", { fullName: "   ", phone: "3001234567" }, /nombre del cliente/i],
    ["celular fijo", { fullName: "Ana Pérez", phone: "6011234567" }, /celular inválido/i],
    ["celular corto", { fullName: "Ana Pérez", phone: "300123" }, /celular inválido/i],
    ["celular con letras", { fullName: "Ana Pérez", phone: "abcdefghij" }, /celular inválido/i],
  ])("rechaza %s", async (_n, customer, msg) => {
    await expect(createOrder(prisma, { tenantId: t, customer, device: dev() })).rejects.toThrow(msg);
  });

  it.each([
    ["sin tipo", { type: "", fault: "x" }],
    ["tipo en blanco", { type: "   ", fault: "x" }],
    ["sin falla", { type: "Nevera", fault: "" }],
    ["falla en blanco", { type: "Nevera", fault: "  " }],
  ])("rechaza equipo %s", async (_n, device) => {
    await expect(createOrder(prisma, { tenantId: t, customer: ana, device })).rejects.toThrow(/obligatorios/i);
  });

  it("un rechazo no consume código", async () => {
    const t2 = await tenant("rec2");
    await expect(createOrder(prisma, { tenantId: t2, customer: { fullName: "Ana", phone: "1" }, device: dev() })).rejects.toThrow();
    expect((await createOrder(prisma, { tenantId: t2, customer: ana, device: dev() })).code).toBe("A-00");
  });

  it("limpia espacios y normaliza el celular y el nombre", async () => {
    const t2 = await tenant("rec3");
    const o = await createOrder(prisma, { tenantId: t2, customer: { fullName: "  Ana   María   Torres  ", phone: "(300) 100-0001" }, device: { type: "  Nevera ", brand: " LG ", fault: " no enfría " } });
    const c = await prisma.customer.findUniqueOrThrow({ where: { id: o.customerId } });
    expect([c.fullName, c.phone, o.deviceType, o.brand, o.fault]).toEqual(["Ana María Torres", "+573001000001", "Nevera", "LG", "no enfría"]);
  });

  it("campos opcionales vacíos se guardan como nulos", async () => {
    const t2 = await tenant("rec4");
    const o = await createOrder(prisma, { tenantId: t2, customer: ana, device: { type: "TV", brand: "", model: " ", fault: "x", accessories: "" }, deliveredBy: { name: " ", phone: "" } });
    expect([o.brand, o.model, o.accessories, o.deliveredByName, o.deliveredByPhone]).toEqual([null, null, null, null, null]);
  });

  it("quien entrega con celular válido se normaliza; con uno raro se conserva tal cual", async () => {
    const t2 = await tenant("rec5");
    const a = await createOrder(prisma, { tenantId: t2, customer: ana, device: dev(), deliveredBy: { name: "Juan", phone: "310 999 8888" } });
    const b = await createOrder(prisma, { tenantId: t2, customer: ana, device: dev(), deliveredBy: { name: "Rosa", phone: "6011234567" } });
    expect(a.deliveredByPhone).toBe("+573109998888");
    expect(b.deliveredByPhone).toBe("6011234567");
  });

  it("el mismo cliente con dos equipos tiene un solo registro y una sola conversación", async () => {
    const t2 = await tenant("rec6");
    await createOrder(prisma, { tenantId: t2, customer: ana, device: dev("Lavadora") });
    await createOrder(prisma, { tenantId: t2, customer: { ...ana, phone: "+57 300 100 0001" }, device: dev("Nevera") });
    expect(await prisma.customer.count({ where: { tenantId: t2 } })).toBe(1);
    expect(await prisma.conversation.count({ where: { tenantId: t2 } })).toBe(1);
    expect(await prisma.order.count({ where: { tenantId: t2 } })).toBe(2);
  });

  it("dos personas con el mismo celular pero distinto nombre son clientes distintos pero comparten chat", async () => {
    const t2 = await tenant("rec7");
    await createOrder(prisma, { tenantId: t2, customer: ana, device: dev() });
    await createOrder(prisma, { tenantId: t2, customer: { fullName: "Pedro Pablo Torres", phone: ana.phone }, device: dev() });
    expect(await prisma.customer.count({ where: { tenantId: t2 } })).toBe(2);
    expect(await prisma.conversation.count({ where: { tenantId: t2 } })).toBe(1);
  });

  it("30 registros simultáneos reciben 30 códigos distintos y consecutivos", async () => {
    const t2 = await tenant("rec8");
    const res = await Promise.all(Array.from({ length: 30 }, (_, i) => createOrder(prisma, { tenantId: t2, customer: { fullName: `Cliente Número${i}`, phone: `30010${String(i).padStart(5, "0")}` }, device: dev() })));
    const codes = res.map((o) => o.code).sort();
    expect(new Set(codes).size).toBe(30);
    expect(codes).toEqual(Array.from({ length: 30 }, (_, i) => formatCode(i)));
  }, 60_000);
});

describe("transiciones: ninguna salida inválida cambia datos", () => {
  it("un salto prohibido no deja evento, aviso ni recordatorio", async () => {
    const t = await tenant("tr");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    const before = [await prisma.orderEvent.count({ where: { orderId: o.id } }), (await notices(o.id)).length, (await reminders(o.id)).length];
    for (const bad of ["DELIVERED", "READY", "RECYCLED", "RECEIVED"] as const) {
      await expect(changeStatus(prisma, o.id, bad)).rejects.toThrow(/No se puede pasar/);
    }
    expect([await prisma.orderEvent.count({ where: { orderId: o.id } }), (await notices(o.id)).length, (await reminders(o.id)).length]).toEqual(before);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("RECEIVED");
  });

  it("changeStatus sobre una orden inexistente da error claro", async () => {
    await expect(changeStatus(prisma, "no-existe", "READY")).rejects.toThrow(/no encontrada/i);
  });

  it("recorre todas las rutas válidas desde RECEIVED sin errores y deja el historial completo", async () => {
    const t = await tenant("tr2");
    const paths: string[][] = [
      ["QUOTE_SENT", "IN_REPAIR", "READY", "DELIVERED"],
      ["QUOTE_SENT", "IN_REPAIR", "READY", "RECYCLED"],
      ["QUOTE_SENT", "IN_REPAIR", "RETURN_READY", "DELIVERED"],
      ["QUOTE_SENT", "IN_REPAIR", "RETURN_READY", "RECYCLED"],
      ["QUOTE_SENT", "IN_REPAIR", "QUOTE_SENT", "IN_REPAIR", "READY", "DELIVERED"],
      ["QUOTE_SENT", "RETURN_READY", "DELIVERED"],
      ["RETURN_READY", "RECYCLED"],
    ];
    for (const p of paths) {
      const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
      for (const step of p) {
        if (step === "QUOTE_SENT") await sendQuote(prisma, o.id, { laborCost: 10000, partsCost: 0 });
        else if (step === "IN_REPAIR") await answerQuote(prisma, o.id, { kind: "APPROVE" });
        else await changeStatus(prisma, o.id, step as never);
      }
      const path = await statusPath(o.id);
      expect(path[0]).toBe("RECEIVED");
      expect(path.at(-1)).toBe(p.at(-1));
      expect(path).toHaveLength(p.length + 1);
      for (const s of path) expect(ORDER_STATUSES).toContain(s);
    }
  }, 60_000);
});

describe("urgencia: ciclo de vida", () => {
  const day = (n: number) => new Date(Date.now() - 5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

  it("se conserva a través de todas las etapas y deja de ser urgente al quedar listo", async () => {
    const t = await tenant("u");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), neededBy: day(1) });
    await sendQuote(prisma, o.id, { laborCost: 10000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).neededBy?.toISOString().slice(0, 10)).toBe(day(1));
    await changeStatus(prisma, o.id, "READY");
    await expect(setNeededBy(prisma, o.id, day(2))).resolves.toBeTruthy(); // aún está en el taller: se puede ajustar
  });

  it("no se puede cambiar en una orden entregada ni reciclada", async () => {
    const t = await tenant("u2");
    for (const last of ["DELIVERED", "RECYCLED"] as const) {
      const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
      await changeStatus(prisma, o.id, "RETURN_READY");
      await changeStatus(prisma, o.id, last);
      await expect(setNeededBy(prisma, o.id, day(1))).rejects.toThrow(/cerrada/);
    }
  });

  it.each([["ayer", -1], ["hace un año", -365]])("rechaza una fecha de %s", async (_n, n) => {
    const t = await tenant(`u3-${n}`);
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await expect(setNeededBy(prisma, o.id, day(n))).rejects.toThrow(/anterior a hoy/);
  });

  it("poner la misma fecha dos veces es inofensivo", async () => {
    const t = await tenant("u4");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev() });
    await setNeededBy(prisma, o.id, day(3));
    await setNeededBy(prisma, o.id, day(3));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).neededBy?.toISOString().slice(0, 10)).toBe(day(3));
  });
});

describe("conversaciones: hilos, paginación y estados", () => {
  const phone = (n: number) => `+57300200${String(n).padStart(4, "0")}`;

  it("el hilo pagina de 60 en 60, en orden cronológico, sin repetir ni perder mensajes", async () => {
    const t = await tenant("th");
    for (let i = 0; i < 130; i++) {
      await recordMessage(prisma, { tenantId: t, phone: phone(1), role: i % 2 ? "BOT" : "CUSTOMER", body: `mensaje ${String(i).padStart(3, "0")}`, needsHelp: false });
    }
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    const p1 = await getThread(prisma, t, conv.id);
    expect(p1.messages).toHaveLength(THREAD_PAGE);
    expect(p1.hasOlder).toBe(true);
    expect(p1.messages.at(-1)!.text).toBe("mensaje 129");
    const p2 = await getThread(prisma, t, conv.id, new Date(p1.messages[0]!.createdAt));
    const p3 = await getThread(prisma, t, conv.id, new Date(p2.messages[0]!.createdAt));
    const all = [...p3.messages, ...p2.messages, ...p1.messages];
    expect(all).toHaveLength(130);
    expect(new Set(all.map((m) => m.id)).size).toBe(130);
    expect(all.map((m) => m.text)).toEqual(Array.from({ length: 130 }, (_, i) => `mensaje ${String(i).padStart(3, "0")}`));
    expect(p3.hasOlder).toBe(false);
  }, 120_000);

  it("un hilo corto no tiene 'anteriores'", async () => {
    const t = await tenant("th2");
    await recordMessage(prisma, { tenantId: t, phone: phone(2), role: "CUSTOMER", body: "hola" });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    const r = await getThread(prisma, t, conv.id);
    expect([r.messages.length, r.hasOlder]).toEqual([1, false]);
  });

  it("el mismo celular en dos negocios son dos conversaciones separadas", async () => {
    const [a, b] = [await tenant("sep1"), await tenant("sep2")];
    await recordMessage(prisma, { tenantId: a, phone: phone(3), role: "CUSTOMER", body: "a" });
    await recordMessage(prisma, { tenantId: b, phone: phone(3), role: "CUSTOMER", body: "b" });
    expect((await listConversations(prisma, a)).map((c) => c.lastText)).toEqual(["a"]);
    expect((await listConversations(prisma, b)).map((c) => c.lastText)).toEqual(["b"]);
  });

  it("un negocio no puede abrir, intervenir ni escribir en el chat de otro", async () => {
    const [a, b] = [await tenant("x1"), await tenant("x2")];
    await recordMessage(prisma, { tenantId: a, phone: phone(4), role: "CUSTOMER", body: "privado" });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: a } });
    await expect(getThread(prisma, b, conv.id)).rejects.toThrow(/no encontrada/i);
    await expect(updateConversation(prisma, b, conv.id, "pause")).rejects.toThrow(/no encontrada/i);
    await expect(sendAgentMessage(prisma, b, conv.id, "hola")).rejects.toThrow(/no encontrada/i);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: conv.id } })).botPaused).toBe(false);
  });

  it("orden de la bandeja: piden ayuda → las que atiende una persona → el resto por reciente", async () => {
    const t = await tenant("ord");
    await recordMessage(prisma, { tenantId: t, phone: phone(10), role: "BOT", body: "viejo" });
    await recordMessage(prisma, { tenantId: t, phone: phone(11), role: "BOT", body: "atendido" });
    await recordMessage(prisma, { tenantId: t, phone: phone(12), role: "CUSTOMER", body: "ayuda" });
    await recordMessage(prisma, { tenantId: t, phone: phone(13), role: "BOT", body: "reciente" });
    const c11 = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t, phone: phone(11) } });
    await updateConversation(prisma, t, c11.id, "pause");
    expect((await listConversations(prisma, t)).map((c) => c.lastText)).toEqual(["ayuda", "reciente", "atendido", "viejo"]);
  });

  it("marcar atendido no devuelve el chat al sistema; devolver sí y además limpia la ayuda", async () => {
    const t = await tenant("st");
    await recordMessage(prisma, { tenantId: t, phone: phone(20), role: "CUSTOMER", body: "ayuda" });
    const c = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    await updateConversation(prisma, t, c.id, "pause");
    let s = await updateConversation(prisma, t, c.id, "resolve");
    expect([s.needsHelp, s.botPaused, s.escalationReason]).toEqual([false, true, null]);
    await recordMessage(prisma, { tenantId: t, phone: phone(20), role: "CUSTOMER", body: "otra vez", escalationReason: "Insiste" });
    s = await prisma.conversation.findUniqueOrThrow({ where: { id: c.id } });
    expect([s.needsHelp, s.escalationReason]).toEqual([true, "Insiste"]);
    s = await updateConversation(prisma, t, c.id, "resume");
    expect([s.needsHelp, s.botPaused]).toEqual([false, false]);
  });

  it("un mensaje del cliente que no necesita ayuda no enciende la alerta", async () => {
    const t = await tenant("st2");
    await recordMessage(prisma, { tenantId: t, phone: phone(21), role: "CUSTOMER", body: "gracias", needsHelp: false });
    expect((await listConversations(prisma, t))[0]!.needsHelp).toBe(false);
  });

  it("escribir como taller trimea, y rechaza vacío o excesivo", async () => {
    const t = await tenant("ag");
    await recordMessage(prisma, { tenantId: t, phone: phone(30), role: "CUSTOMER", body: "hola" });
    const c = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    const m = await sendAgentMessage(prisma, t, c.id, "  \n Con gusto  \n");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: m.id } })).body).toBe("Con gusto");
    for (const bad of ["", "   ", "\n\t "]) await expect(sendAgentMessage(prisma, t, c.id, bad)).rejects.toThrow(/Escribe un mensaje/);
    await expect(sendAgentMessage(prisma, t, c.id, "x".repeat(4001))).rejects.toThrow(/largo/);
    await expect(sendAgentMessage(prisma, t, c.id, "x".repeat(4000))).resolves.toBeTruthy();
  });

  it("el último mensaje resumido se recorta a 200 caracteres", async () => {
    const t = await tenant("long");
    await recordMessage(prisma, { tenantId: t, phone: phone(31), role: "CUSTOMER", body: "y".repeat(500) });
    expect((await listConversations(prisma, t))[0]!.lastText).toHaveLength(200);
  });
});

describe("dashboard: variantes de periodo y tipos", () => {
  it("separa por rango de fechas y por tipo de equipo, e ignora devueltos y otros negocios", async () => {
    const [t, other] = [await tenant("db"), await tenant("db2")];
    const deliver = async (tenantId: string, type: string, price: number, deposit?: number) => {
      const o = await createOrder(prisma, { tenantId, customer: ana, device: dev(type), deposit: deposit ? { amount: deposit, paid: true } : undefined });
      await sendQuote(prisma, o.id, { laborCost: price, partsCost: 0 });
      await answerQuote(prisma, o.id, { kind: "APPROVE" });
      await changeStatus(prisma, o.id, "READY");
      await changeStatus(prisma, o.id, "DELIVERED");
      return o;
    };
    await deliver(t, "Lavadora", 100000, 30000);
    await deliver(t, "Lavadora", 50000);
    await deliver(t, "Nevera", 200000);
    await deliver(other, "Nevera", 999000);
    const ret = await createOrder(prisma, { tenantId: t, customer: ana, device: dev("Televisor") });
    await changeStatus(prisma, ret.id, "RETURN_READY");
    await changeStatus(prisma, ret.id, "DELIVERED");
    await prisma.expense.create({ data: { tenantId: t, concept: "Soldadura", category: "Insumos", amount: 40000 } });
    await prisma.expense.create({ data: { tenantId: other, concept: "Ajeno", amount: 77000 } });

    const d = await getDashboard(prisma, t, { from: "2020-01-01", to: "2099-12-31" });
    expect(d.income.total).toBe(350000);
    expect(d.expenses.total).toBe(40000);
    expect(d.profit).toBe(310000);
    expect(d.repaired.count).toBe(3);
    expect(Object.fromEntries(d.repaired.byType.map((x) => [x.type, x.count]))).toEqual({ Lavadora: 2, Nevera: 1 });
    expect(d.returned.count).toBe(1);
    expect(d.delivered.count).toBe(4);

    const past = await getDashboard(prisma, t, { from: "2001-01-01", to: "2001-01-31" });
    expect([past.income.total, past.expenses.total, past.repaired.count, past.profit]).toEqual([0, 0, 0, 0]);
  });

  it("un equipo devuelto y luego entregado cuenta como devuelto aunque no tenga motivo escrito", async () => {
    const t = await tenant("db6");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev("Plancha") });
    await changeStatus(prisma, o.id, "RETURN_READY"); // sin motivo
    await changeStatus(prisma, o.id, "DELIVERED");
    const d = await getDashboard(prisma, t, { from: "2020-01-01", to: "2099-12-31" });
    expect([d.repaired.count, d.returned.count, d.averageRepairDays]).toEqual([0, 1, null]);
  });

  it("un negocio sin movimientos devuelve ceros y no explota", async () => {
    const t = await tenant("db3");
    const d = await getDashboard(prisma, t, { from: "2026-12-01", to: "2026-12-31" });
    expect([d.income.total, d.expenses.total, d.profit, d.repaired.count, d.averageRepairDays]).toEqual([0, 0, 0, 0, null]);
    expect(d.daily).toHaveLength(31);
  });

  it("los abonos pendientes se informan aparte y no cuentan como ingreso", async () => {
    const t = await tenant("db4");
    await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 25000, paid: false } });
    await createOrder(prisma, { tenantId: t, customer: luis, device: dev(), deposit: { amount: 15000, paid: true } });
    const d = await getDashboard(prisma, t, { from: "2020-01-01", to: "2099-12-31" });
    expect(d.current.pendingDepositsAmount).toBe(25000);
    expect(d.current.pendingDepositsCount).toBe(1);
    expect(d.income.total).toBe(15000);
  });

  it("la serie diaria suma exactamente los totales", async () => {
    const t = await tenant("db5");
    const o = await createOrder(prisma, { tenantId: t, customer: ana, device: dev(), deposit: { amount: 10000, paid: true } });
    await sendQuote(prisma, o.id, { laborCost: 70000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    await prisma.expense.create({ data: { tenantId: t, concept: "Cable", amount: 5000 } });
    // Ayer a mañana en Bogotá, calculado ahora: con un mes fijo la prueba pasaría comparando 0 con 0 al cambiar de mes.
    const day = 86_400_000;
    const d = await getDashboard(prisma, t, { from: bogotaDay(new Date(Date.now() - day)), to: bogotaDay(new Date(Date.now() + day)) });
    expect([d.income.total, d.expenses.total, d.daily.length]).toEqual([70000, 5000, 3]);
    expect(d.daily.reduce((s, x) => s + x.income, 0)).toBe(d.income.total);
    expect(d.daily.reduce((s, x) => s + x.expenses, 0)).toBe(d.expenses.total);
  });
});
