import type { OrderStatus, Prisma, PrismaClient, ReminderKind } from "@prisma/client";
import { isWithinBusinessHours, nextBusinessWindow } from "../domain/businessHours.js";
import { DomainError, NotFoundError } from "../errors.js";
import { pickupDailyMessage, pickupFinalMessage, pickupReminderMessage, quoteReminderMessage, type BuiltMessage, type MessageContext } from "../messages/templates.js";
import { queueCustomerNotice } from "./conversations.js";
import { lockOrder, transition } from "./orders.js";

/**
 * Recordatorios al cliente. El sistema los programa (cotización sin respuesta, retiro a 30 y 60 días) y, al vencer en
 * horario de atención, los envía solo: pone el aviso en el chat del cliente, en la misma cola de WhatsApp que los demás
 * avisos. En el portal solo queda lo que necesita a una persona:
 * - el reciclaje, que no se puede deshacer y por eso lo confirma alguien;
 * - un aviso retenido porque alguien está atendiendo ese chat;
 * - un aviso que WhatsApp no pudo entregar (por ejemplo, el número no tiene WhatsApp).
 *
 * `sentAt` es cuándo el sistema lo envió (o, en el de reciclaje, cuándo se confirmó) y `messageId` el aviso que salió.
 */

export type ReminderView = "next" | "sent";
export type ReminderState = "SCHEDULED" | "NEEDS" | "SENT" | "CANCELLED";
export type ReminderNeed = "RECYCLE" | "HELD" | "FAILED";

const DAY_MS = 86_400_000;
export const MAX_SNOOZE_DAYS = 30;

const INCLUDE = {
  order: {
    select: {
      id: true,
      code: true,
      status: true,
      deviceType: true,
      brand: true,
      finalPrice: true,
      customer: { select: { fullName: true, phone: true } },
      quotes: { orderBy: { version: "desc" }, take: 1, select: { total: true } },
    },
  },
  message: { select: { id: true, status: true, body: true, scheduledAt: true, sentAt: true } },
} satisfies Prisma.ReminderInclude;

type Row = Prisma.ReminderGetPayload<{ include: typeof INCLUDE }>;

export interface ReminderItem {
  id: string;
  kind: ReminderKind;
  state: ReminderState;
  need: ReminderNeed | null;
  dueAt: Date;
  sentAt: Date | null;
  cancelledAt: Date | null;
  resolvedAt: Date | null;
  /** «2 de 5» en los de cotización y «3 de 7» en los diarios de retiro; null en los demás. */
  step: { n: number; of: number } | null;
  /** El texto que le llega al cliente: el que salió o, si todavía no sale, el que se enviará. */
  text: string | null;
  message: { id: string; status: string; scheduledAt: Date; sentAt: Date | null } | null;
  order: { id: string; code: string; status: string; deviceType: string; brand: string | null; amount: number | null };
  customer: { fullName: string; phone: string };
}

const ctxOf = (o: Row["order"]): MessageContext => ({ customerName: o.customer.fullName, code: o.code, deviceType: o.deviceType, brand: o.brand });

/** El aviso de cada tipo. El de reciclaje no le manda nada al cliente: es una tarea del taller. */
function messageFor(kind: ReminderKind, c: MessageContext): BuiltMessage | null {
  if (kind === "QUOTE_DAILY") return quoteReminderMessage(c);
  if (kind === "PICKUP_DAILY") return pickupDailyMessage(c);
  if (kind === "PICKUP_30D") return pickupReminderMessage(c);
  if (kind === "PICKUP_FINAL_60D") return pickupFinalMessage(c);
  return null;
}

/** En qué estado tiene que seguir el equipo para que el aviso tenga sentido. */
const VALID_FOR: Record<ReminderKind, OrderStatus[]> = {
  QUOTE_DAILY: ["QUOTE_SENT"],
  PICKUP_DAILY: ["READY", "RETURN_READY"],
  PICKUP_30D: ["READY", "RETURN_READY"],
  PICKUP_FINAL_60D: ["READY", "RETURN_READY"],
  AUTO_RECYCLE: ["READY", "RETURN_READY"],
};

/** Qué necesita a una persona: el reciclaje vencido, o un aviso que quedó retenido o no se pudo entregar. */
function needOf(r: Row, now: Date): ReminderNeed | null {
  if (r.cancelledAt) return null;
  if (r.kind === "AUTO_RECYCLE") return !r.sentAt && r.dueAt <= now ? "RECYCLE" : null;
  if (!r.sentAt || r.resolvedAt || !r.message) return null;
  if (r.message.status === "HELD") return "HELD";
  if (r.message.status === "FAILED") return "FAILED";
  return null;
}

function toItem(r: Row, now: Date, steps: Map<string, { n: number; of: number }>): ReminderItem {
  const need = needOf(r, now);
  const state: ReminderState = r.cancelledAt ? "CANCELLED" : need ? "NEEDS" : r.sentAt ? "SENT" : "SCHEDULED";
  return {
    id: r.id,
    kind: r.kind,
    state,
    need,
    dueAt: r.dueAt,
    sentAt: r.sentAt,
    cancelledAt: r.cancelledAt,
    resolvedAt: r.resolvedAt,
    step: steps.get(r.id) ?? null,
    text: r.message?.body ?? messageFor(r.kind, ctxOf(r.order))?.body ?? null,
    message: r.message ? { id: r.message.id, status: r.message.status, scheduledAt: r.message.scheduledAt, sentAt: r.message.sentAt } : null,
    order: {
      id: r.order.id,
      code: r.order.code,
      status: r.order.status,
      deviceType: r.order.deviceType,
      brand: r.order.brand,
      amount: r.order.quotes[0]?.total ?? r.order.finalPrice ?? null,
    },
    customer: r.order.customer,
  };
}

/** Los recordatorios que se repiten cada día y se muestran como «2 de 5». */
const SERIES: ReminderKind[] = ["QUOTE_DAILY", "PICKUP_DAILY"];

/** «2 de 5»: el lugar de cada recordatorio diario entre los de su equipo y tipo (los descartados no cuentan). */
async function seriesSteps(db: Prisma.TransactionClient | PrismaClient, rows: Row[]): Promise<Map<string, { n: number; of: number }>> {
  const orderIds = [...new Set(rows.filter((r) => SERIES.includes(r.kind)).map((r) => r.orderId))];
  const map = new Map<string, { n: number; of: number }>();
  if (!orderIds.length) return map;
  const all = await db.reminder.findMany({
    where: { orderId: { in: orderIds }, kind: { in: SERIES }, OR: [{ cancelledAt: null }, { sentAt: { not: null } }] },
    select: { id: true, orderId: true, kind: true },
    orderBy: { dueAt: "asc" },
  });
  const groups = new Map<string, string[]>();
  for (const r of all) groups.set(`${r.orderId}:${r.kind}`, [...(groups.get(`${r.orderId}:${r.kind}`) ?? []), r.id]);
  for (const ids of groups.values()) ids.forEach((id, i) => map.set(id, { n: i + 1, of: ids.length }));
  return map;
}

/** El más próximo pendiente de cada equipo y tipo: los demás del mismo tipo esperan su turno. */
function nextPerOrderAndKind(rows: Row[]): Row[] {
  const seen = new Map<string, Row>();
  for (const r of rows) {
    const key = `${r.orderId}:${r.kind}`;
    const prev = seen.get(key);
    if (!prev || r.dueAt < prev.dueAt) seen.set(key, r);
  }
  return [...seen.values()];
}

/** Fin del día de hoy en Colombia (UTC−5, sin horario de verano). */
function endOfBogotaDay(now: Date): Date {
  const local = new Date(now.getTime() - 5 * 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) + 5 * 3_600_000);
}

const needsWhere = (tenantId: string, now: Date): Prisma.ReminderWhereInput => ({
  order: { tenantId },
  cancelledAt: null,
  OR: [
    { kind: "AUTO_RECYCLE", sentAt: null, dueAt: { lte: now } },
    { kind: { not: "AUTO_RECYCLE" }, sentAt: { not: null }, resolvedAt: null, message: { status: { in: ["HELD", "FAILED"] } } },
  ],
});

export async function listReminders(
  prisma: PrismaClient,
  tenantId: string,
  view: ReminderView,
  now = new Date(),
): Promise<{ counts: { today: number; needs: number; sentWeek: number }; items: ReminderItem[] }> {
  const needsRows = await prisma.reminder.findMany({ where: needsWhere(tenantId, now), include: INCLUDE, orderBy: { dueAt: "asc" } });
  // Un reciclaje se muestra una vez por equipo aunque haya quedado más de uno vencido.
  const needs = needsRows.filter((r, i) => r.kind !== "AUTO_RECYCLE" || needsRows.findIndex((x) => x.kind === "AUTO_RECYCLE" && x.orderId === r.orderId) === i);
  const pendingRows = await prisma.reminder.findMany({
    where: { order: { tenantId }, sentAt: null, cancelledAt: null, kind: { not: "AUTO_RECYCLE" } },
    include: INCLUDE,
    orderBy: { dueAt: "asc" },
  });
  const scheduled = nextPerOrderAndKind(pendingRows).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  const endOfToday = endOfBogotaDay(now);
  const sentWeek = await prisma.reminder.count({ where: { order: { tenantId }, kind: { not: "AUTO_RECYCLE" }, sentAt: { gte: new Date(now.getTime() - 7 * DAY_MS) } } });
  const counts = { today: scheduled.filter((r) => r.dueAt < endOfToday).length, needs: needs.length, sentWeek };

  if (view === "next") {
    const rows = [...needs, ...scheduled.slice(0, 200)];
    const steps = await seriesSteps(prisma, rows);
    return { counts, items: rows.map((r) => toItem(r, now, steps)) };
  }
  const sent = await prisma.reminder.findMany({
    where: { order: { tenantId }, OR: [{ sentAt: { not: null } }, { cancelledAt: { not: null }, sentAt: null }] },
    include: INCLUDE,
    orderBy: [{ sentAt: { sort: "desc", nulls: "last" } }, { cancelledAt: "desc" }],
    take: 100,
  });
  const steps = await seriesSteps(prisma, sent);
  return { counts, items: sent.map((r) => toItem(r, now, steps)) };
}

/** Todo lo de un equipo: lo que necesita a alguien, lo próximo (uno por tipo) y luego lo enviado o descartado. */
export async function listOrderReminders(prisma: PrismaClient, tenantId: string, orderId: string, now = new Date()): Promise<ReminderItem[]> {
  const rows = await prisma.reminder.findMany({ where: { orderId, order: { tenantId } }, include: INCLUDE });
  const steps = await seriesSteps(prisma, rows);
  const items = rows.map((r) => toItem(r, now, steps));
  const byDue = (a: ReminderItem, b: ReminderItem) => a.dueAt.getTime() - b.dueAt.getTime();
  const needs = items.filter((i) => i.state === "NEEDS");
  const pendingIds = new Set(nextPerOrderAndKind(rows.filter((r) => !r.sentAt && !r.cancelledAt && r.kind !== "AUTO_RECYCLE")).map((r) => r.id));
  const upcoming = items.filter((i) => pendingIds.has(i.id)).sort(byDue);
  const when = (i: ReminderItem) => (i.sentAt ?? i.cancelledAt ?? i.dueAt).getTime();
  const done = items.filter((i) => i.state === "SENT" || (i.state === "CANCELLED" && !i.sentAt)).sort((a, b) => when(b) - when(a));
  return [...needs, ...upcoming, ...done];
}

/** Burbuja de la pestaña Recordatorios: lo que necesita a una persona. */
export async function countNeedsReminders(prisma: PrismaClient, tenantId: string, now = new Date()): Promise<number> {
  const rows = await prisma.reminder.findMany({ where: needsWhere(tenantId, now), select: { id: true, orderId: true, kind: true } });
  // Un reciclaje cuenta una vez por equipo; cada aviso retenido o fallido cuenta por separado.
  return new Set(rows.map((r) => (r.kind === "AUTO_RECYCLE" ? `recycle:${r.orderId}` : r.id))).size;
}

/**
 * Envía los recordatorios vencidos. Corre cada minuto y solo en horario de atención, así que lo que vence de noche o el
 * fin de semana sale en la siguiente ventana. Por equipo y tipo sale uno solo (el más reciente vencido); los anteriores
 * quedan reemplazados. Si ya venció el aviso final de retiro, el de 30 días no se manda. Si el equipo ya no está en la
 * etapa (el cliente respondió, ya lo recogieron) o el cliente fue anonimizado, el recordatorio se cancela.
 * Devuelve cuántos avisos se pusieron en cola.
 */
export async function dispatchDueReminders(
  prisma: PrismaClient,
  now = new Date(),
  opts: { log?: (m: string) => void; tenantId?: string; onQueued?: (tenantId: string) => void } = {},
): Promise<number> {
  if (!isWithinBusinessHours(now)) return 0;
  const due = await prisma.reminder.findMany({
    where: { sentAt: null, cancelledAt: null, dueAt: { lte: now }, kind: { not: "AUTO_RECYCLE" }, ...(opts.tenantId ? { order: { tenantId: opts.tenantId } } : {}) },
    include: { order: { include: { customer: true } } },
    orderBy: { dueAt: "asc" },
    take: 500,
  });
  const byOrder = new Map<string, typeof due>();
  for (const r of due) byOrder.set(r.orderId, [...(byOrder.get(r.orderId) ?? []), r]);

  let sent = 0;
  const notified = new Set<string>();
  for (const rows of byOrder.values()) {
    // Del retiro, solo cuenta el más avanzado que haya vencido (el aviso final reemplaza al de 30 días).
    const pickup = rows.filter((r) => r.kind !== "QUOTE_DAILY");
    const finalDue = pickup.some((r) => r.kind === "PICKUP_FINAL_60D");
    const groups = new Map<ReminderKind, typeof due>();
    for (const r of rows) groups.set(r.kind, [...(groups.get(r.kind) ?? []), r]);
    for (const [kind, group] of groups) {
      const latest = group.reduce((a, b) => (b.dueAt > a.dueAt ? b : a));
      const ids = group.map((r) => r.id);
      const order = latest.order;
      const skip = !VALID_FOR[kind].includes(order.status) || !!order.customer.anonymizedAt || ((kind === "PICKUP_30D" || kind === "PICKUP_DAILY") && finalDue);
      try {
        const queued = await prisma.$transaction(async (tx) => {
          if (skip) {
            await tx.reminder.updateMany({ where: { id: { in: ids }, sentAt: null, cancelledAt: null }, data: { cancelledAt: now } });
            return false;
          }
          // Se reclaman con la condición «sigue pendiente»: si dos procesos corren a la vez, solo uno lo envía.
          const older = ids.filter((id) => id !== latest.id);
          if (older.length) await tx.reminder.updateMany({ where: { id: { in: older }, sentAt: null, cancelledAt: null }, data: { cancelledAt: now } });
          const claimed = await tx.reminder.updateMany({ where: { id: latest.id, sentAt: null, cancelledAt: null }, data: { sentAt: now } });
          if (claimed.count === 0) return false;
          const built = messageFor(kind, { customerName: order.customer.fullName, code: order.code, deviceType: order.deviceType, brand: order.brand })!;
          // Un recordatorio anterior igual que nadie ha enviado queda reemplazado: el cliente no recibe dos.
          await tx.message.updateMany({ where: { orderId: order.id, direction: "OUT", template: built.template, status: { in: ["QUEUED", "HELD"] } }, data: { status: "CANCELLED" } });
          const message = await queueCustomerNotice(tx, {
            tenantId: order.tenantId,
            customerId: order.customerId,
            phone: order.customer.phone,
            orderId: order.id,
            message: built,
            at: now,
            automatic: true,
          });
          if (message) await tx.reminder.update({ where: { id: latest.id }, data: { messageId: message.id } });
          await tx.orderEvent.create({ data: { orderId: order.id, type: "REMINDER_SENT", note: `Recordatorio enviado: ${LABEL[kind]}`, at: now } });
          return true;
        });
        if (queued) {
          sent++;
          notified.add(latest.order.tenantId);
        }
      } catch (e) {
        // Un recordatorio con problemas no frena a los demás: se reintenta en la siguiente vuelta.
        opts.log?.(`No se pudo enviar el recordatorio ${latest.id} (${order.code}): ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  for (const tenantId of notified) opts.onQueued?.(tenantId);
  return sent;
}

async function pendingOrThrow(tx: Prisma.TransactionClient, tenantId: string, id: string) {
  const r = await tx.reminder.findFirst({ where: { id, order: { tenantId } } });
  if (!r) throw new NotFoundError("Recordatorio no encontrado");
  if (r.sentAt) throw new DomainError(r.kind === "AUTO_RECYCLE" ? "Este reciclaje ya se confirmó" : "Este recordatorio ya se envió");
  if (r.cancelledAt) throw new DomainError("Este recordatorio ya se descartó");
  return r;
}

/** Orden en que se deben cumplir los recordatorios de retiro de un mismo equipo. */
const PICKUP_ORDER: ReminderKind[] = ["PICKUP_DAILY", "PICKUP_30D", "PICKUP_FINAL_60D", "AUTO_RECYCLE"];

/** El recordatorio pendiente más próximo de un tipo posterior al dado (null si no hay o el tipo no tiene orden). */
async function nextReminderOfOrder(tx: Prisma.TransactionClient, orderId: string, kind: ReminderKind) {
  const at = PICKUP_ORDER.indexOf(kind);
  if (at < 0) return null;
  return tx.reminder.findFirst({
    where: { orderId, kind: { in: PICKUP_ORDER.slice(at + 1) }, sentAt: null, cancelledAt: null },
    orderBy: { dueAt: "asc" },
    select: { kind: true, dueAt: true },
  });
}

const LABEL: Record<ReminderKind, string> = {
  QUOTE_DAILY: "cotización sin respuesta",
  PICKUP_DAILY: "ya está listo para recoger (diario)",
  PICKUP_30D: "retiro a los 30 días",
  PICKUP_FINAL_60D: "aviso final de retiro (60 días)",
  AUTO_RECYCLE: "reciclaje del equipo",
};

/**
 * El último aviso le da al cliente 24 horas. Preparado no es enviado (en modo manual lo manda una persona), así que no
 * se recicla mientras siga por enviar ni antes de un día de haber salido. Si no se pudo entregar o alguien decidió no
 * mandarlo (por ejemplo, llamó), no frena.
 */
async function assertFinalNoticeGiven(tx: Prisma.TransactionClient, orderId: string, now: Date) {
  const final = await tx.reminder.findFirst({
    where: { orderId, kind: "PICKUP_FINAL_60D", messageId: { not: null } },
    orderBy: { dueAt: "desc" },
    select: { message: { select: { status: true, sentAt: true } } },
  });
  const message = final?.message;
  if (!message || message.status === "FAILED" || message.status === "CANCELLED") return;
  if (message.status === "QUEUED" || message.status === "HELD") throw new DomainError("Primero envíale al cliente el último aviso: está en «Por enviar»");
  if (message.sentAt && now.getTime() - message.sentAt.getTime() < DAY_MS) {
    throw new DomainError("El último aviso salió hace menos de 24 horas: hay que darle ese plazo al cliente");
  }
}

/** Confirma el reciclaje: el equipo pasa a «reciclado». Los demás recordatorios los envía el sistema. */
export async function completeReminder(prisma: PrismaClient, tenantId: string, id: string, now = new Date(), actorId?: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const r = await pendingOrThrow(tx, tenantId, id);
    if (r.kind !== "AUTO_RECYCLE") throw new DomainError("Este recordatorio lo envía el sistema");
    if (r.dueAt > now) throw new DomainError("Todavía no se cumple el plazo del aviso final");
    // Mismo orden de bloqueo que cualquier cambio de etapa (equipo y luego recordatorios): así no se traban entre sí.
    await lockOrder(tx, r.orderId);
    await assertFinalNoticeGiven(tx, r.orderId, now);
    const closed = await tx.reminder.updateMany({
      where: { orderId: r.orderId, kind: r.kind, sentAt: null, cancelledAt: null, dueAt: { lte: r.dueAt } },
      data: { sentAt: now },
    });
    // Dos toques a la vez: el segundo ya no encuentra nada pendiente y no repite el reciclaje.
    if (closed.count === 0) throw new DomainError("Este reciclaje ya se confirmó");
    await transition(tx, r.orderId, "RECYCLED", { note: "Reciclado desde el portal tras el aviso final", at: now, actorId });
  });
}

/** Un aviso retenido o que no se pudo entregar, resuelto a mano (por ejemplo, se llamó al cliente). */
export async function resolveReminder(prisma: PrismaClient, tenantId: string, id: string, now = new Date(), actorId?: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const r = await tx.reminder.findFirst({ where: { id, order: { tenantId } }, include: { message: { select: { status: true } } } });
    if (!r) throw new NotFoundError("Recordatorio no encontrado");
    if (!r.sentAt || !r.message || !["HELD", "FAILED"].includes(r.message.status)) throw new DomainError("Este recordatorio no necesita que lo resuelvas");
    const done = await tx.reminder.updateMany({ where: { id, resolvedAt: null }, data: { resolvedAt: now } });
    if (done.count === 0) throw new DomainError("Este recordatorio ya se resolvió");
    await tx.orderEvent.create({ data: { orderId: r.orderId, type: "REMINDER_DONE", note: `Recordatorio resuelto a mano: ${LABEL[r.kind]}`, at: now, actorId } });
  });
}

/** Lo corre a otro día de atención; no se puede pasar de 30 días. */
export async function snoozeReminder(prisma: PrismaClient, tenantId: string, id: string, days: number, now = new Date()): Promise<Date> {
  if (!Number.isInteger(days) || days < 1 || days > MAX_SNOOZE_DAYS) throw new DomainError(`Se puede posponer de 1 a ${MAX_SNOOZE_DAYS} días`);
  return prisma.$transaction(async (tx) => {
    const r = await pendingOrThrow(tx, tenantId, id);
    const dueAt = nextBusinessWindow(new Date(Math.max(now.getTime(), r.dueAt.getTime()) + days * DAY_MS));
    // Los recordatorios de retiro van en orden (30 días, aviso final, reciclaje): uno no puede pasar al que le sigue.
    const next = await nextReminderOfOrder(tx, r.orderId, r.kind);
    if (next && dueAt >= next.dueAt) {
      throw new DomainError(`No se puede posponer hasta esa fecha: pasaría el siguiente recordatorio (${LABEL[next.kind]}). Pospón primero ese o elige menos días.`);
    }
    // Los vencidos anteriores del mismo equipo y tipo quedan reemplazados por este, para que no reaparezcan.
    await tx.reminder.updateMany({ where: { orderId: r.orderId, kind: r.kind, sentAt: null, cancelledAt: null, dueAt: { lt: r.dueAt }, id: { not: id } }, data: { cancelledAt: now } });
    await tx.reminder.update({ where: { id }, data: { dueAt } });
    return dueAt;
  });
}

/** «No enviar este aviso»: lo cancela sin mandarlo y queda en el historial del equipo. */
export async function dismissReminder(prisma: PrismaClient, tenantId: string, id: string, now = new Date(), actorId?: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const r = await pendingOrThrow(tx, tenantId, id);
    const closed = await tx.reminder.updateMany({ where: { orderId: r.orderId, kind: r.kind, sentAt: null, cancelledAt: null, dueAt: { lte: r.dueAt } }, data: { cancelledAt: now } });
    if (closed.count === 0) throw new DomainError("Este recordatorio ya se descartó");
    await tx.orderEvent.create({ data: { orderId: r.orderId, type: "REMINDER_DISMISSED", note: `Recordatorio descartado: ${LABEL[r.kind]}`, at: now, actorId } });
  });
}
