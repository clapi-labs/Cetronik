import type { Prisma, PrismaClient, ReminderKind } from "@prisma/client";
import { nextBusinessWindow } from "../domain/businessHours.js";
import { DomainError, NotFoundError } from "../errors.js";
import { transition } from "./orders.js";

/**
 * Recordatorios gestionados desde el portal. Mientras WhatsApp no esté conectado nadie los envía: aparecen
 * como tareas («Pendientes») y quien atiende el negocio los marca como atendidos, los pospone o los descarta.
 * `sentAt` significa «atendido» (a mano o, más adelante, enviado por el sistema).
 */

export type ReminderView = "due" | "upcoming" | "history";
export type ReminderState = "DUE" | "UPCOMING" | "DONE" | "CANCELLED";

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
} satisfies Prisma.ReminderInclude;

type Row = Prisma.ReminderGetPayload<{ include: typeof INCLUDE }>;

export interface ReminderItem {
  id: string;
  kind: ReminderKind;
  state: ReminderState;
  dueAt: Date;
  handledAt: Date | null;
  cancelledAt: Date | null;
  order: { id: string; code: string; status: string; deviceType: string; brand: string | null; amount: number | null };
  customer: { fullName: string; phone: string };
}

function toItem(r: Row, now: Date): ReminderItem {
  const state: ReminderState = r.sentAt ? "DONE" : r.cancelledAt ? "CANCELLED" : r.dueAt <= now ? "DUE" : "UPCOMING";
  return {
    id: r.id,
    kind: r.kind,
    state,
    dueAt: r.dueAt,
    handledAt: r.sentAt,
    cancelledAt: r.cancelledAt,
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

/** Un equipo con tres recordatorios de cotización vencidos es una sola tarea: se muestra uno por equipo y tipo. */
function onePerOrderAndKind(rows: Row[], keep: "latest" | "earliest"): Row[] {
  const seen = new Map<string, Row>();
  for (const r of rows) {
    const key = `${r.orderId}:${r.kind}`;
    const prev = seen.get(key);
    if (!prev || (keep === "latest" ? r.dueAt > prev.dueAt : r.dueAt < prev.dueAt)) seen.set(key, r);
  }
  return [...seen.values()];
}

const pendingOf = (tenantId: string): Prisma.ReminderWhereInput => ({ sentAt: null, cancelledAt: null, order: { tenantId } });

export async function listReminders(prisma: PrismaClient, tenantId: string, view: ReminderView, now = new Date()): Promise<{ counts: { due: number; upcoming: number }; items: ReminderItem[] }> {
  const pending = await prisma.reminder.findMany({ where: pendingOf(tenantId), include: INCLUDE, orderBy: { dueAt: "asc" } });
  const due = onePerOrderAndKind(pending.filter((r) => r.dueAt <= now), "latest").sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  const upcoming = onePerOrderAndKind(pending.filter((r) => r.dueAt > now), "earliest").sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  const counts = { due: due.length, upcoming: upcoming.length };
  if (view === "due") return { counts, items: due.map((r) => toItem(r, now)) };
  if (view === "upcoming") return { counts, items: upcoming.slice(0, 100).map((r) => toItem(r, now)) };
  const done = await prisma.reminder.findMany({
    where: { order: { tenantId }, OR: [{ sentAt: { not: null } }, { cancelledAt: { not: null } }] },
    include: INCLUDE,
  });
  const when = (r: Row) => (r.sentAt ?? r.cancelledAt ?? r.dueAt).getTime();
  return { counts, items: done.sort((a, b) => when(b) - when(a)).slice(0, 100).map((r) => toItem(r, now)) };
}

/** Todo lo programado para un equipo: pendientes (vencidos y próximos, uno por tipo) y luego los atendidos o descartados. */
export async function listOrderReminders(prisma: PrismaClient, tenantId: string, orderId: string, now = new Date()): Promise<ReminderItem[]> {
  const rows = await prisma.reminder.findMany({ where: { orderId, order: { tenantId } }, include: INCLUDE });
  const pending = rows.filter((r) => !r.sentAt && !r.cancelledAt);
  const byDue = (a: Row, b: Row) => a.dueAt.getTime() - b.dueAt.getTime();
  const due = onePerOrderAndKind(pending.filter((r) => r.dueAt <= now), "latest").sort(byDue);
  const upcoming = onePerOrderAndKind(pending.filter((r) => r.dueAt > now), "earliest").sort(byDue);
  const when = (r: Row) => (r.sentAt ?? r.cancelledAt ?? r.dueAt).getTime();
  const done = rows.filter((r) => r.sentAt || r.cancelledAt).sort((a, b) => when(b) - when(a));
  return [...due, ...upcoming, ...done].map((r) => toItem(r, now));
}

export async function countDueReminders(prisma: PrismaClient, tenantId: string, now = new Date()): Promise<number> {
  const rows = await prisma.reminder.findMany({ where: { ...pendingOf(tenantId), dueAt: { lte: now } }, select: { orderId: true, kind: true } });
  return new Set(rows.map((r) => `${r.orderId}:${r.kind}`)).size;
}

async function pendingOrThrow(tx: Prisma.TransactionClient, tenantId: string, id: string) {
  const r = await tx.reminder.findFirst({ where: { id, order: { tenantId } } });
  if (!r) throw new NotFoundError("Recordatorio no encontrado");
  if (r.sentAt) throw new DomainError("Este recordatorio ya se atendió");
  if (r.cancelledAt) throw new DomainError("Este recordatorio ya se descartó");
  return r;
}

/** Orden en que se deben cumplir los recordatorios de retiro de un mismo equipo. */
const PICKUP_ORDER: ReminderKind[] = ["PICKUP_30D", "PICKUP_FINAL_60D", "AUTO_RECYCLE"];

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
  PICKUP_30D: "retiro a los 30 días",
  PICKUP_FINAL_60D: "aviso final de retiro (60 días)",
  AUTO_RECYCLE: "reciclaje del equipo",
};

/**
 * Marca el recordatorio como atendido (junto con los anteriores vencidos del mismo equipo y tipo, que se muestran
 * como una sola tarea). El de reciclaje, además, pasa el equipo a «reciclado».
 */
export async function completeReminder(prisma: PrismaClient, tenantId: string, id: string, now = new Date(), actorId?: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const r = await pendingOrThrow(tx, tenantId, id);
    if (r.dueAt > now) throw new DomainError("Este recordatorio todavía no vence");
    const closed = await tx.reminder.updateMany({
      where: { orderId: r.orderId, kind: r.kind, sentAt: null, cancelledAt: null, dueAt: { lte: r.dueAt } },
      data: { sentAt: now },
    });
    // Dos toques a la vez: el segundo ya no encuentra nada pendiente y no repite el evento ni el reciclaje.
    if (closed.count === 0) throw new DomainError("Este recordatorio ya se atendió");
    if (r.kind === "AUTO_RECYCLE") {
      await transition(tx, r.orderId, "RECYCLED", { note: "Reciclado desde el portal tras el aviso final", at: now, actorId });
    } else {
      await tx.orderEvent.create({ data: { orderId: r.orderId, type: "REMINDER_DONE", note: `Recordatorio atendido: ${LABEL[r.kind]}`, at: now, actorId } });
    }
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

export async function dismissReminder(prisma: PrismaClient, tenantId: string, id: string, now = new Date(), actorId?: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const r = await pendingOrThrow(tx, tenantId, id);
    const closed = await tx.reminder.updateMany({ where: { orderId: r.orderId, kind: r.kind, sentAt: null, cancelledAt: null, dueAt: { lte: r.dueAt } }, data: { cancelledAt: now } });
    if (closed.count === 0) throw new DomainError("Este recordatorio ya se atendió");
    await tx.orderEvent.create({ data: { orderId: r.orderId, type: "REMINDER_DISMISSED", note: `Recordatorio descartado: ${LABEL[r.kind]}`, at: now, actorId } });
  });
}
