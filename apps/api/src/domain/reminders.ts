import { nextBusinessWindow } from "./businessHours.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Recordatorios de cotización: uno diario durante 5 días, o hasta que el cliente responda. */
export const QUOTE_REMINDER_DAYS = 5;

export function quoteReminderTimes(quoteSentAt: Date): Date[] {
  // Un recordatorio por día hábil. Si el día cae en fin de semana se pasa al siguiente día de atención,
  // y si con eso coincidiría con el anterior, se corre un día más: el cliente nunca recibe dos el mismo día.
  const times: Date[] = [];
  for (let i = 0; i < QUOTE_REMINDER_DAYS; i++) {
    const natural = quoteSentAt.getTime() + (i + 1) * DAY_MS;
    const afterPrevious = times.length ? times[times.length - 1]!.getTime() + DAY_MS : natural;
    times.push(nextBusinessWindow(new Date(Math.max(natural, afterPrevious))));
  }
  return times;
}

export type PickupReminderKind = "PICKUP_30D" | "PICKUP_FINAL_60D" | "AUTO_RECYCLE";

/**
 * Recordatorios de retiro, contados desde que el equipo queda terminado (listo o devuelto sin reparar).
 * A los 30 días: recordatorio. A los 60: aviso final (24 h para recoger o se recicla).
 * 24 h después del aviso final una persona confirma el reciclaje en el portal (no se puede deshacer).
 */
export function pickupReminders(finishedAt: Date): { kind: PickupReminderKind; at: Date }[] {
  const finalAt = nextBusinessWindow(new Date(finishedAt.getTime() + 60 * DAY_MS));
  return [
    { kind: "PICKUP_30D", at: nextBusinessWindow(new Date(finishedAt.getTime() + 30 * DAY_MS)) },
    { kind: "PICKUP_FINAL_60D", at: finalAt },
    { kind: "AUTO_RECYCLE", at: new Date(finalAt.getTime() + DAY_MS) },
  ];
}
