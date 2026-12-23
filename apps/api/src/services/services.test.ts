import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { changeStatus, createOrder, setNeededBy, DomainError, setDeposit } from "./orders.js";
import { bogotaDay } from "./dashboard.js";
import { answerQuote, sendQuote } from "./quotes.js";

// Requiere la base de datos local (docker compose up -d db) con las migraciones aplicadas.
const prisma = new PrismaClient();
let tenantId: string;

const customer = { fullName: "María Pérez Gómez", phone: "300 123 4567" };
const device = { type: "Lavadora", brand: "Samsung", fault: "No centrifuga" };

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { name: `test-${Date.now()}` } });
  tenantId = t.id;
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("recepción de equipos", () => {
  it("asigna códigos consecutivos A-00, A-01 …", async () => {
    const a = await createOrder(prisma, { tenantId, customer, device });
    const b = await createOrder(prisma, { tenantId, customer, device: { ...device, type: "Nevera" } });
    expect(a.code).toBe("A-00");
    expect(b.code).toBe("A-01");
    expect(a.status).toBe("RECEIVED");
  });

  it("reutiliza al cliente por nombre y celular", async () => {
    const o = await createOrder(prisma, { tenantId, customer: { ...customer, phone: "+57 300-123-4567" }, device });
    const count = await prisma.customer.count({ where: { tenantId, phone: "+573001234567" } });
    expect(count).toBe(1);
    expect(o.customerId).toBeTruthy();
  });

  it("rechaza datos inválidos", async () => {
    await expect(createOrder(prisma, { tenantId, customer: { ...customer, phone: "123" }, device })).rejects.toThrow(DomainError);
    await expect(createOrder(prisma, { tenantId, customer: { ...customer, fullName: "   " }, device })).rejects.toThrow(DomainError);
    await expect(createOrder(prisma, { tenantId, customer, device: { ...device, fault: " " } })).rejects.toThrow(DomainError);
  });

  it("registros simultáneos nunca repiten código", async () => {
    const orders = await Promise.all(Array.from({ length: 8 }, () => createOrder(prisma, { tenantId, customer, device })));
    expect(new Set(orders.map((o) => o.code)).size).toBe(8);
  });

  it("guarda quién entrega y el abono", async () => {
    const o = await createOrder(prisma, {
      tenantId,
      customer,
      device,
      deliveredBy: { name: "Juan Pérez", phone: "3109998888" },
      deposit: { amount: 20000, paid: true },
    });
    expect(o.deliveredByName).toBe("Juan Pérez");
    expect(o.deliveredByPhone).toBe("+573109998888");
    expect(o.depositPaid).toBe(true);
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "DEPOSIT" } })).toBe(1);
  });
});

describe("abono", () => {
  it("se puede marcar como recibido en cualquier etapa sin duplicar el pago", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device, deposit: { amount: 30000, paid: false } });
    await sendQuote(prisma, o.id, { laborCost: 50000, partsCost: 40000 });
    const paid = await setDeposit(prisma, o.id, { paid: true });
    expect(paid.depositPaid).toBe(true);
    await setDeposit(prisma, o.id, { paid: true });
    expect(await prisma.payment.count({ where: { orderId: o.id, kind: "DEPOSIT" } })).toBe(1);
    const back = await setDeposit(prisma, o.id, { paid: false });
    expect(back.depositPaid).toBe(false);
    expect(back.depositPaidAt).toBeNull();
  });

  it("exige un monto si la orden no tenía abono", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await expect(setDeposit(prisma, o.id, { paid: true })).rejects.toThrow(DomainError);
    const withAmount = await setDeposit(prisma, o.id, { amount: 15000, paid: true });
    expect(withAmount.depositAmount).toBe(15000);
  });
});

describe("cotización y cliente que quiere negociar", () => {
  it("si quiere negociar avisa al portal, Daniel recotiza y aprueba: pasa solo a reparación", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    const q1 = await sendQuote(prisma, o.id, { laborCost: 80000, partsCost: 70000 });
    expect(q1.total).toBe(150000);
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "QUOTE_DAILY", cancelledAt: null } })).toBe(5);

    const waiting = await answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: "Me parece muy caro" });
    expect(waiting.status).toBe("QUOTE_SENT"); // el sistema no regatea: la orden sigue en cotización
    const chat = await prisma.conversation.findFirstOrThrow({ where: { tenantId, phone: "+573001234567" } });
    expect(chat.needsHelp).toBe(true);
    expect(chat.botPaused).toBe(true);
    expect(chat.escalationReason).toBe("Quiere negociar el precio");

    const q2 = await sendQuote(prisma, o.id, { laborCost: 60000, partsCost: 70000 });
    expect(q2.version).toBe(2);
    expect((await prisma.quote.findUnique({ where: { id: q1.id } }))!.status).toBe("SUPERSEDED");
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "QUOTE_DAILY", cancelledAt: null } })).toBe(5);

    const approved = await answerQuote(prisma, o.id, { kind: "APPROVE", payNow: false });
    expect(approved.status).toBe("IN_REPAIR");
    expect(approved.finalPrice).toBe(130000);
    expect(approved.payNow).toBe(false);
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "QUOTE_DAILY", cancelledAt: null } })).toBe(0);
  });

  it("si el cliente rechaza, queda para devolución", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await sendQuote(prisma, o.id, { laborCost: 100000, partsCost: 0 });
    const r = await answerQuote(prisma, o.id, { kind: "REJECT" });
    expect(r.status).toBe("RETURN_READY");
    expect(r.returnReason).toBeTruthy();
    expect(r.finishedAt).not.toBeNull();
  });

  it("no acepta respuesta sin cotización pendiente", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await expect(answerQuote(prisma, o.id, { kind: "APPROVE" })).rejects.toThrow(DomainError);
  });
});

describe("cierre del equipo", () => {
  it("terminado programa los recordatorios de retiro y entregar los cancela", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await sendQuote(prisma, o.id, { laborCost: 50000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE", payNow: true });
    const ready = await changeStatus(prisma, o.id, "READY");
    expect(ready.finishedAt).not.toBeNull();
    const kinds = (await prisma.reminder.findMany({ where: { orderId: o.id, cancelledAt: null } })).map((r) => r.kind).sort();
    expect(kinds).toEqual(["AUTO_RECYCLE", ...Array<string>(7).fill("PICKUP_DAILY"), "PICKUP_FINAL_60D"]);

    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await prisma.reminder.count({ where: { orderId: o.id, cancelledAt: null } })).toBe(0);
    const balance = await prisma.payment.findMany({ where: { orderId: o.id, kind: "BALANCE" } });
    expect(balance.map((p) => p.amount)).toEqual([50000]);
  });

  it("al entregar solo se cobra el saldo después del abono", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device, deposit: { amount: 20000, paid: true } });
    await sendQuote(prisma, o.id, { laborCost: 60000, partsCost: 40000 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    const total = await prisma.payment.aggregate({ where: { orderId: o.id }, _sum: { amount: true } });
    expect(total._sum.amount).toBe(100000);
  });

  it("devolver sin cotización aprobada no genera ingreso", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await changeStatus(prisma, o.id, "RETURN_READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    expect(await prisma.payment.count({ where: { orderId: o.id } })).toBe(0);
  });

  it("el devuelto sin reparar también tiene recordatorios de retiro", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await changeStatus(prisma, o.id, "RETURN_READY", { returnReason: "No hay repuesto" });
    expect(await prisma.reminder.count({ where: { orderId: o.id, cancelledAt: null } })).toBe(9);
  });

  it("no permite saltos de etapa y deja historial", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await expect(changeStatus(prisma, o.id, "DELIVERED")).rejects.toThrow(DomainError);
    await changeStatus(prisma, o.id, "RETURN_READY");
    // Con orden explícito: sin él Postgres puede devolver las filas en cualquier orden y la prueba falla a ratos.
    const events = await prisma.orderEvent.findMany({ where: { orderId: o.id }, orderBy: [{ at: "asc" }, { id: "asc" }] });
    expect(events.map((e) => e.type)).toEqual(["CREATED", "STATUS_CHANGE"]);
  });

  it("un código se libera al entregar y vuelve a usarse tras dar la vuelta", async () => {
    const t = await prisma.tenant.create({ data: { name: `wrap-${Date.now()}` } });
    // Equipo con el último código posible ya entregado; el siguiente da la vuelta a A-00.
    const c = await prisma.customer.create({ data: { tenantId: t.id, fullName: "Ana Ruiz", phone: "+573001112222" } });
    await prisma.order.create({
      data: { tenantId: t.id, code: "Z-99", customerId: c.id, deviceType: "TV", fault: "x", status: "DELIVERED" },
    });
    const next = await createOrder(prisma, { tenantId: t.id, customer, device });
    expect(next.code).toBe("A-00");
  });
});

describe("urgencia del equipo", () => {
  const today = bogotaDay(new Date());
  const tomorrow = bogotaDay(new Date(Date.now() + 86_400_000));

  it("se registra con fecha límite y 'para hoy' es válido", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device, neededBy: today });
    expect(o.neededBy?.toISOString().slice(0, 10)).toBe(today);
  });

  it("rechaza una fecha límite pasada", async () => {
    const yesterday = bogotaDay(new Date(Date.now() - 86_400_000));
    await expect(createOrder(prisma, { tenantId, customer, device, neededBy: yesterday })).rejects.toThrow(/anterior a hoy/);
  });

  it("se puede poner, cambiar y quitar; deja huella en el historial", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    expect(o.neededBy).toBeNull();
    expect((await setNeededBy(prisma, o.id, tomorrow)).neededBy?.toISOString().slice(0, 10)).toBe(tomorrow);
    expect((await setNeededBy(prisma, o.id, null)).neededBy).toBeNull();
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "URGENCY_CHANGE" } })).toBe(2);
  });

  it("no se puede cambiar en una orden cerrada", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device });
    await changeStatus(prisma, o.id, "RETURN_READY", { returnReason: "Sin solución" });
    await changeStatus(prisma, o.id, "DELIVERED");
    await expect(setNeededBy(prisma, o.id, tomorrow)).rejects.toThrow(/cerrada/);
  });
});
