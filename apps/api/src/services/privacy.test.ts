import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { changeStatus, createOrder } from "./orders.js";
import { answerQuote, sendQuote } from "./quotes.js";
import { recordMessage } from "./conversations.js";
import { anonymizeCustomer, CONSENT_VERSION, customersDueForAnonymization, exportCustomerData, runRetention } from "./privacy.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let tenantId: string;
let n = 0;
const phone = () => `310${String(Date.now() % 10_000_000 + ++n).padStart(7, "0")}`;

async function delivered(p = phone(), name = "Rosa Elena Vargas") {
  const o = await createOrder(prisma, {
    tenantId,
    customer: { fullName: name, phone: p },
    device: { type: "Lavadora", fault: "No centrifuga" },
    deliveredBy: { name: "Vecino", phone: "3125550000" },
    consent: { channel: "VERBAL_LOCAL" },
  });
  const q = await sendQuote(prisma, o.id, { laborCost: 40000, partsCost: 10000 });
  await answerQuote(prisma, o.id, { kind: "APPROVE" });
  await changeStatus(prisma, o.id, "READY");
  await changeStatus(prisma, o.id, "DELIVERED");
  return { order: o, quote: q, phone: p };
}

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `priv-${suffix}` } })).id;
});
afterAll(() => prisma.$disconnect());

describe("autorización de datos (Ley 1581)", () => {
  it("se guarda la prueba de la autorización al registrar el equipo", async () => {
    const { order } = await delivered();
    const c = await prisma.customer.findUniqueOrThrow({ where: { id: order.customerId } });
    expect(c.consentChannel).toBe("VERBAL_LOCAL");
    expect(c.consentVersion).toBe(CONSENT_VERSION);
    expect(c.consentAt).toBeInstanceOf(Date);
  });
});

describe("consulta del titular", () => {
  it("exporta sus datos, equipos, pagos y mensajes; otro negocio no puede", async () => {
    const { order, phone: p } = await delivered();
    await recordMessage(prisma, { tenantId, phone: `+57${p}`, customerId: order.customerId, role: "CUSTOMER", body: "¿Ya está lista?" });
    const data = await exportCustomerData(prisma, tenantId, order.customerId);
    expect(data.customer.fullName).toBe("Rosa Elena Vargas");
    expect(data.customer.consent?.channel).toBe("VERBAL_LOCAL");
    expect(data.orders[0]!.deliveredBy?.name).toBe("Vecino");
    expect(data.orders[0]!.payments.reduce((a, x) => a + x.amount, 0)).toBe(50000);
    expect(data.messages.some((m) => m.body === "¿Ya está lista?")).toBe(true);
    await expect(exportCustomerData(prisma, "otro-negocio", order.customerId)).rejects.toThrow(/no encontrado/);
  });
});

describe("supresión / anonimización", () => {
  it("no se puede con equipos en el taller", async () => {
    const o = await createOrder(prisma, { tenantId, customer: { fullName: "Luis Ángel Pardo", phone: phone() }, device: { type: "TV", fault: "No enciende" } });
    await expect(anonymizeCustomer(prisma, tenantId, o.customerId)).rejects.toThrow(/equipos en el taller/);
  });

  it("borra nombre, celulares, mensajes y notas, y conserva los montos", async () => {
    const { order, phone: p } = await delivered();
    await recordMessage(prisma, { tenantId, phone: `+57${p}`, customerId: order.customerId, role: "CUSTOMER", body: "Gracias, soy Rosa" });
    const paidBefore = await prisma.payment.aggregate({ where: { orderId: order.id }, _sum: { amount: true } });

    const c = await anonymizeCustomer(prisma, tenantId, order.customerId);
    expect(c.fullName).toBe("Titular anonimizado");
    expect(c.phone).not.toContain(p);
    expect(c.anonymizedAt).toBeInstanceOf(Date);

    const o = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.deliveredByName).toBeNull();
    expect(o.deliveredByPhone).toBeNull();
    expect(o.finalPrice).toBe(50000);
    expect((await prisma.payment.aggregate({ where: { orderId: order.id }, _sum: { amount: true } }))._sum.amount).toBe(paidBefore._sum.amount);
    expect(await prisma.message.count({ where: { orderId: order.id } })).toBe(0);
    const convs = await prisma.conversation.findMany({ where: { tenantId, customerId: order.customerId } });
    expect(convs.every((cv) => cv.phone.startsWith("anon:") && cv.lastText === "")).toBe(true);
    expect(await prisma.message.count({ where: { conversationId: { in: convs.map((cv) => cv.id) } } })).toBe(0);
    expect(await prisma.orderEvent.count({ where: { orderId: order.id, note: { contains: "anonimizados" } } })).toBe(1);
  });

  it("es idempotente y el mismo celular puede volver como cliente nuevo", async () => {
    const { order, phone: p } = await delivered();
    await anonymizeCustomer(prisma, tenantId, order.customerId);
    await anonymizeCustomer(prisma, tenantId, order.customerId);
    const again = await createOrder(prisma, { tenantId, customer: { fullName: "Rosa Elena Vargas", phone: p }, device: { type: "Nevera", fault: "No enfría" } });
    expect(again.customerId).not.toBe(order.customerId);
  });
});

describe("plazo de conservación", () => {
  it("vence 24 meses después del último equipo cerrado, no antes, y nunca con equipos activos", async () => {
    const old = await delivered();
    const recent = await delivered();
    const inShop = await createOrder(prisma, { tenantId, customer: { fullName: "Marta Gil", phone: phone() }, device: { type: "TV", fault: "Rayas" } });
    // Simular que el primer cliente cerró hace 25 meses.
    const longAgo = new Date(Date.now() - 25 * 30 * 86_400_000);
    await prisma.customer.update({ where: { id: old.order.customerId }, data: { createdAt: longAgo } });
    await prisma.order.update({ where: { id: old.order.id }, data: { receivedAt: longAgo, deliveredAt: longAgo } });
    await prisma.customer.update({ where: { id: inShop.customerId }, data: { createdAt: longAgo } });
    await prisma.order.update({ where: { id: inShop.id }, data: { receivedAt: longAgo } });

    const due = await customersDueForAnonymization(prisma, tenantId);
    expect(due).toContain(old.order.customerId);
    expect(due).not.toContain(recent.order.customerId);
    expect(due).not.toContain(inShop.customerId);
  });
  it("el trabajo automático anonimiza solo a los vencidos y no repite", async () => {
    const old = await delivered();
    const recent = await delivered();
    const longAgo = new Date(Date.now() - 25 * 30 * 86_400_000);
    await prisma.customer.update({ where: { id: old.order.customerId }, data: { createdAt: longAgo } });
    await prisma.order.update({ where: { id: old.order.id }, data: { receivedAt: longAgo, deliveredAt: longAgo } });
    const logs: string[] = [];
    expect(await runRetention(prisma, new Date(), (m) => logs.push(m))).toBeGreaterThanOrEqual(1);
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: old.order.customerId } })).anonymizedAt).not.toBeNull();
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: recent.order.customerId } })).anonymizedAt).toBeNull();
    expect(logs.join()).toContain("anonimizado");
    expect(await runRetention(prisma)).toBe(0);
  });
});
