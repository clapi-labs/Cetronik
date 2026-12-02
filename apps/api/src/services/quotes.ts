import type { Order, PrismaClient, Quote } from "@prisma/client";
import { isAwaitingQuoteAnswer } from "../domain/orderStatus.js";
import { quoteMessage } from "../messages/templates.js";
import { NotFoundError } from "../errors.js";
import { queueCustomerNotice, recordMessage } from "./conversations.js";
import { DomainError, scheduleQuoteReminders, transition, cancelReminders } from "./orders.js";

export interface SendQuoteInput {
  laborCost: number;
  partsCost: number;
  notes?: string;
}

function assertMoney(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0) throw new DomainError(`${label} debe ser un monto entero en COP, sin negativos`);
}

/**
 * Daniel envía una cotización, o una nueva versión si habló con el cliente desde el portal.
 * La revisión no se cobra: solo se cotiza mano de obra y repuestos.
 */
export async function sendQuote(prisma: PrismaClient, orderId: string, input: SendQuoteInput): Promise<Quote> {
  assertMoney(input.laborCost, "La mano de obra");
  assertMoney(input.partsCost, "Los repuestos");
  const total = input.laborCost + input.partsCost;
  if (total <= 0) throw new DomainError("El total de la cotización debe ser mayor a cero");

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundError("Orden no encontrada");

    const previous = await tx.quote.findFirst({ where: { orderId }, orderBy: { version: "desc" } });
    if (previous && (previous.status === "SENT")) {
      await tx.quote.update({ where: { id: previous.id }, data: { status: "SUPERSEDED" } });
    }
    const quote = await tx.quote.create({
      data: {
        orderId,
        version: (previous?.version ?? 0) + 1,
        laborCost: input.laborCost,
        partsCost: input.partsCost,
        total,
        notes: input.notes ?? null,
      },
    });
    if (order.status !== "QUOTE_SENT") await transition(tx, orderId, "QUOTE_SENT", { note: `Cotización v${quote.version}: ${total} COP` });
    // Los recordatorios diarios parten de cero con cada versión enviada.
    await cancelReminders(tx, orderId, ["QUOTE_DAILY"]);
    await scheduleQuoteReminders(tx, orderId, quote.sentAt);
    const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId } });
    await queueCustomerNotice(tx, {
      tenantId: order.tenantId,
      customerId: customer.id,
      phone: customer.phone,
      orderId,
      message: quoteMessage(
        { customerName: customer.fullName, code: order.code, deviceType: order.deviceType, brand: order.brand },
        { laborCost: input.laborCost, partsCost: input.partsCost, total, version: quote.version },
      ),
    });
    return quote;
  });
}

export type QuoteAnswer =
  | { kind: "APPROVE"; payNow?: boolean }
  | { kind: "REJECT"; reason?: string }
  /** El cliente quiere hablar del precio: no se negocia por el bot, se avisa al portal para que Daniel intervenga. */
  | { kind: "WANTS_TO_TALK"; message: string };

/** Respuesta del cliente (por WhatsApp, o registrada por Daniel). Atiende aprobar, rechazar o pedir hablar con Daniel. */
export async function answerQuote(prisma: PrismaClient, orderId: string, answer: QuoteAnswer): Promise<Order> {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundError("Orden no encontrada");
    if (!isAwaitingQuoteAnswer(order.status)) throw new DomainError(`La orden ${order.code} no tiene una cotización pendiente`);
    const quote = await tx.quote.findFirst({ where: { orderId }, orderBy: { version: "desc" } });
    if (!quote) throw new DomainError("La orden no tiene cotización");
    const answeredAt = new Date();

    if (answer.kind === "APPROVE") {
      await tx.quote.update({ where: { id: quote.id }, data: { status: "APPROVED", answeredAt } });
      await tx.order.update({ where: { id: orderId }, data: { finalPrice: quote.total, payNow: answer.payNow ?? null } });
      return transition(tx, orderId, "IN_REPAIR", { note: `Cotización v${quote.version} aprobada` });
    }
    if (answer.kind === "REJECT") {
      await tx.quote.update({ where: { id: quote.id }, data: { status: "REJECTED", answeredAt, clientNote: answer.reason ?? null } });
      return transition(tx, orderId, "RETURN_READY", {
        note: `Cotización v${quote.version} rechazada`,
        returnReason: answer.reason ?? "El cliente rechazó la cotización",
        rejected: true,
      });
    }
    // El bot no regatea: la cotización sigue vigente, el chat pasa a Daniel y el portal lo avisa.
    const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId } });
    await recordMessage(tx, {
      tenantId: order.tenantId,
      phone: customer.phone,
      customerId: customer.id,
      role: "CUSTOMER",
      body: answer.message,
      orderId,
      needsHelp: true,
      escalationReason: "Quiere negociar el precio",
    });
    await tx.conversation.update({ where: { tenantId_phone: { tenantId: order.tenantId, phone: customer.phone } }, data: { botPaused: true } });
    await tx.orderEvent.create({ data: { orderId, type: "NOTE", note: `El cliente quiere hablar del precio de la cotización v${quote.version}` } });
    return order;
  });
}
