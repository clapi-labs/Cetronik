import { nextBusinessWindow } from "./businessHours.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Recordatorios de cotización: uno diario durante 5 días, o hasta que el cliente responda. */
export const QUOTE_REMINDER_DAYS = 5;

/** Recordatorios de «ya está listo para recoger»: uno diario durante la primera semana, o hasta que lo recojan. */
export const PICKUP_DAILY_REMINDERS = 7;

/**
 * Un recordatorio por día hábil, empezando al día siguiente. Si el día cae en fin de semana se pasa al siguiente día de
 * atención, y si con eso coincidiría con el anterior, se corre un día más: el cliente nunca recibe dos el mismo día.
 */
function dailyTimes(from: Date, count: number): Date[] {
  const times: Date[] = [];
  for (let i = 0; i < count; i++) {
    const natural = from.getTime() + (i + 1) * DAY_MS;
    const afterPrevious = times.length ? times[times.length - 1]!.getTime() + DAY_MS : natural;
    times.push(nextBusinessWindow(new Date(Math.max(natural, afterPrevious))));
  }
  return times;
}

export const quoteReminderTimes = (quoteSentAt: Date): Date[] => dailyTimes(quoteSentAt, QUOTE_REMINDER_DAYS);

export type PickupReminderKind = "PICKUP_DAILY" | "PICKUP_FINAL_60D" | "AUTO_RECYCLE";

/**
 * Recordatorios de retiro, contados desde que el equipo queda terminado (listo o devuelto sin reparar).
 * Durante la primera semana: un recordatorio diario de que ya está listo. A los 60 días: aviso final (24 h para recoger o se recicla).
 * (Los equipos que quedaron listos antes de este cambio conservan su recordatorio de 30 días: «PICKUP_30D».)
 * 24 h después del aviso final una persona confirma el reciclaje en el portal (no se puede deshacer).
 */
export function pickupReminders(finishedAt: Date): { kind: PickupReminderKind; at: Date }[] {
  const finalAt = nextBusinessWindow(new Date(finishedAt.getTime() + 60 * DAY_MS));
  return [
    ...dailyTimes(finishedAt, PICKUP_DAILY_REMINDERS).map((at) => ({ kind: "PICKUP_DAILY" as const, at })),
    { kind: "PICKUP_FINAL_60D", at: finalAt },
    { kind: "AUTO_RECYCLE", at: new Date(finalAt.getTime() + DAY_MS) },
  ];
}
