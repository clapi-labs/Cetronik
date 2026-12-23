import type { Order, Prisma, PrismaClient, Quote } from "@prisma/client";
import { isAwaitingQuoteAnswer } from "../domain/orderStatus.js";
import { quoteMessage } from "../messages/templates.js";
import { NotFoundError } from "../errors.js";
import { normalizePhone } from "../domain/phone.js";
import { queueCustomerNotice, recordMessage } from "./conversations.js";
import { DomainError, lockOrder, scheduleQuoteReminders, transition, cancelReminders, withdrawReminderNotices } from "./orders.js";

export interface SendQuoteInput {
  laborCost: number;
  partsCost: number;
  notes?: string;
  /** Usuario del portal que la envía (queda en el historial del equipo). */
  actorId?: string;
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
    await lockOrder(tx, orderId);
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
    if (order.status !== "QUOTE_SENT") await transition(tx, orderId, "QUOTE_SENT", { note: `Cotización v${quote.version}: ${total} COP`, actorId: input.actorId });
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
  /** `paid`: la reparación ya quedó pagada, así que se registra el pago y al entregar no hay saldo. */
  | { kind: "APPROVE"; payNow?: boolean; paid?: boolean }
  | { kind: "REJECT"; reason?: string }
  /** El cliente quiere hablar del precio: el sistema no negocia, se avisa al portal para que Daniel intervenga. */
  | { kind: "WANTS_TO_TALK"; message: string };

/**
 * Lo que debe cumplir una respuesta que llega por WhatsApp (R3 del modelo de amenazas):
 * - `quoteId`: la cotización que el cliente vio (va en el payload del botón). Si Daniel ya envió otra versión,
 *   la respuesta se rechaza: un botón viejo nunca aprueba un precio que el cliente no vio.
 * - `fromPhone`: quien responde debe ser el cliente de la orden o quien entregó el equipo.
 * - `tenantId`: el negocio dueño del número de WhatsApp por el que llegó la respuesta.
 */
export interface QuoteAnswerGuard {
  quoteId: string;
  fromPhone: string;
  tenantId: string;
}

/** Deja el precio completo como cobrado. Un abono que seguía pendiente queda cubierto por este pago. */
async function registerFullPayment(tx: Prisma.TransactionClient, orderId: string, total: number) {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
  const paid = (await tx.payment.aggregate({ where: { orderId }, _sum: { amount: true } }))._sum.amount ?? 0;
  if (order.depositAmount !== null && !order.depositPaid) {
    await tx.order.update({ where: { id: orderId }, data: { depositAmount: null, depositPaidAt: null } });
  }
  if (total > paid) await tx.payment.create({ data: { orderId, kind: "DEPOSIT", amount: total - paid } });
}

/** Lo que el cliente escribe para aprobar o rechazar. Una pregunta («¿aprobar?») no cuenta. */
export function readQuoteAnswer(text: string): "APPROVED" | "REJECTED" | null {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^[^a-z]+/, "");
  if (plain.includes("?")) return null;
  if (/^(aprobar|aprobado|aprobada|apruebo)\b/.test(plain)) return "APPROVED";
  if (/^(rechazar|rechazado|rechazada|rechazo|no apruebo)\b/.test(plain)) return "REJECTED";
  return null;
}

/**
 * El cliente respondió por WhatsApp. Solo queda anotado en la cotización: el equipo no avanza ni se le manda nada, porque
 * falta que una persona le escriba y marque el pago (o lo devuelva). Se dejan de enviar los recordatorios de respuesta.
 * `seenAt`: cuándo salió el mensaje al que contestó; si es anterior a la cotización vigente, no la aprueba.
 */
export async function noteQuoteAnswer(
  tx: Prisma.TransactionClient,
  orderId: string,
  answer: "APPROVED" | "REJECTED",
  seenAt?: Date,
): Promise<boolean> {
  await lockOrder(tx, orderId);
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
  if (!isAwaitingQuoteAnswer(order.status)) return false;
  const quote = await tx.quote.findFirst({ where: { orderId }, orderBy: { version: "desc" } });
  if (!quote || (seenAt && seenAt < quote.sentAt)) return false;
  if (quote.status !== answer) {
    await tx.quote.update({ where: { id: quote.id }, data: { status: answer, answeredAt: new Date() } });
    const said = answer === "APPROVED" ? "aprobó" : "rechazó";
    await tx.orderEvent.create({ data: { orderId, type: "NOTE", note: `El cliente ${said} por WhatsApp la cotización v${quote.version}` } });
  }
  await cancelReminders(tx, orderId, ["QUOTE_DAILY"]);
  await withdrawReminderNotices(tx, orderId, ["QUOTE_DAILY"]);
  return true;
}

/** La respuesta no corresponde a la cotización vigente o a la persona correcta: se ignora y se avisa al portal. */
export class QuoteAnswerRejected extends DomainError {}

/**
 * Respuesta del cliente (por WhatsApp, o registrada por Daniel). Atiende aprobar, rechazar o pedir hablar con Daniel.
 * Todo lo que llega por WhatsApp DEBE pasar `guard`; sin él solo se usa para lo que registra Daniel.
 */
export async function answerQuote(
  prisma: PrismaClient,
  orderId: string,
  answer: QuoteAnswer,
  guard?: QuoteAnswerGuard,
  /** Usuario del portal que registra la respuesta del cliente (sin valor: llegó por WhatsApp). */
  actorId?: string,
): Promise<Order> {
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order || (guard && order.tenantId !== guard.tenantId)) throw new NotFoundError("Orden no encontrada");
    if (!isAwaitingQuoteAnswer(order.status)) throw new DomainError(`La orden ${order.code} no tiene una cotización pendiente`);
    const quote = await tx.quote.findFirst({ where: { orderId }, orderBy: { version: "desc" } });
    if (!quote) throw new DomainError("La orden no tiene cotización");
    if (guard) {
      if (quote.id !== guard.quoteId || quote.status !== "SENT") {
        throw new QuoteAnswerRejected(`La respuesta es de una cotización que ya no está vigente en la orden ${order.code}`);
      }
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId } });
      const from = normalizePhone(guard.fromPhone, { bare: true });
      const allowed = [customer.phone, order.deliveredByPhone].filter(Boolean).map((p) => normalizePhone(p!, { bare: true }));
      if (!from || !allowed.includes(from)) {
        throw new QuoteAnswerRejected(`La respuesta a la orden ${order.code} llegó desde un número que no es del cliente`);
      }
    }
    const answeredAt = new Date();

    if (answer.kind === "APPROVE") {
      await tx.quote.update({ where: { id: quote.id }, data: { status: "APPROVED", answeredAt } });
      await tx.order.update({ where: { id: orderId }, data: { finalPrice: quote.total, payNow: answer.paid ? true : (answer.payNow ?? null) } });
      if (answer.paid) await registerFullPayment(tx, orderId, quote.total);
      return transition(tx, orderId, "IN_REPAIR", { note: `Cotización v${quote.version} aprobada`, actorId });
    }
    if (answer.kind === "REJECT") {
      await tx.quote.update({ where: { id: quote.id }, data: { status: "REJECTED", answeredAt, clientNote: answer.reason ?? null } });
      return transition(tx, orderId, "RETURN_READY", {
        note: `Cotización v${quote.version} rechazada`,
        returnReason: answer.reason ?? "El cliente rechazó la cotización",
        rejected: true,
        actorId,
      });
    }
    // El sistema no regatea: la cotización sigue vigente, el chat pasa a Daniel y el portal lo avisa.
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
