import { nextBusinessWindow } from "./businessHours.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Recordatorios de cotización: uno diario durante 5 días, o hasta que el cliente responda. */
export const QUOTE_REMINDER_DAYS = 5;

export function quoteReminderTimes(quoteSentAt: Date): Date[] {
  return Array.from({ length: QUOTE_REMINDER_DAYS }, (_, i) =>
    nextBusinessWindow(new Date(quoteSentAt.getTime() + (i + 1) * DAY_MS)),
  );
}

export type PickupReminderKind = "PICKUP_30D" | "PICKUP_FINAL_60D" | "AUTO_RECYCLE";

/**
 * Recordatorios de retiro, contados desde que el equipo queda terminado (listo o devuelto sin reparar).
 * A los 30 días: recordatorio. A los 60: aviso final (24 h para recoger o se recicla).
 * 24 h después del aviso final el sistema recicla solo; Daniel no confirma nada.
 */
export function pickupReminders(finishedAt: Date): { kind: PickupReminderKind; at: Date }[] {
  const finalAt = nextBusinessWindow(new Date(finishedAt.getTime() + 60 * DAY_MS));
  return [
    { kind: "PICKUP_30D", at: nextBusinessWindow(new Date(finishedAt.getTime() + 30 * DAY_MS)) },
    { kind: "PICKUP_FINAL_60D", at: finalAt },
    { kind: "AUTO_RECYCLE", at: new Date(finalAt.getTime() + DAY_MS) },
  ];
}
