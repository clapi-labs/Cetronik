import type { OrderStatus } from "./orderStatus.js";

/**
 * Urgencia: algunos equipos se necesitan para un día concreto ("para hoy", "antes del viernes").
 * Se guarda la fecha límite (día calendario en Colombia) y la urgencia se calcula a partir de ella.
 * Solo cuenta mientras el equipo siga en manos del taller (no cuando ya está listo para retirar).
 */
export type Urgency = "OVERDUE" | "TODAY" | "SOON" | "SCHEDULED";

const WORKING: readonly OrderStatus[] = ["RECEIVED", "QUOTE_SENT", "IN_REPAIR"];
const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

/** Días que faltan (negativo si ya pasó) entre `today` y la fecha límite. */
export function daysUntil(neededBy: string, today: string): number {
  return dayNumber(neededBy) - dayNumber(today);
}

/** `SOON` = dentro de los próximos 2 días. */
export function urgencyOf(neededBy: string | null, status: OrderStatus, today: string): Urgency | null {
  if (!neededBy || !WORKING.includes(status)) return null;
  const d = daysUntil(neededBy, today);
  if (d < 0) return "OVERDUE";
  if (d === 0) return "TODAY";
  if (d <= 2) return "SOON";
  return "SCHEDULED";
}

/** Orden para listar: lo más urgente primero. */
export const URGENCY_RANK: Record<Urgency, number> = { OVERDUE: 0, TODAY: 1, SOON: 2, SCHEDULED: 3 };

/** Lo que Daniel debe tener presente ya: vencido, para hoy o para dentro de uno o dos días. */
export const isPressing = (u: Urgency | null): boolean => u === "OVERDUE" || u === "TODAY" || u === "SOON";

/** Valida una fecha límite nueva: formato AAAA-MM-DD, fecha real y no anterior a hoy. */
export function validateNeededBy(day: string, today: string): string | null {
  if (!DAY_RE.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)) || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day) {
    return "La fecha límite debe tener formato AAAA-MM-DD";
  }
  if (daysUntil(day, today) < 0) return "La fecha límite no puede ser anterior a hoy";
  if (daysUntil(day, today) > 366) return "La fecha límite está demasiado lejos";
  return null;
}
