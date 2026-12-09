import { z } from "zod";
import { DomainError } from "../errors.js";
import { startOfBogotaDay, type DashboardRange } from "../services/dashboard.js";

/** Fecha real "AAAA-MM-DD" (no 2026-02-30) y dentro de un rango sensato: más allá, la base de datos no puede guardarla. */
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha con formato AAAA-MM-DD")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && d.getUTCFullYear() >= 2000 && d.getUTCFullYear() <= 2100;
  }, "Fecha no válida (debe existir y estar entre 2000 y 2100)");

/** Rango pedido en la consulta (por defecto, el mes en curso), validado: fechas reales, en orden y de máximo 400 días. */
export function parseRange(query: unknown, today: string): DashboardRange {
  const q = z.object({ from: day.optional(), to: day.optional() }).parse(query);
  const range = { from: q.from ?? `${today.slice(0, 8)}01`, to: q.to ?? today };
  if (range.from > range.to) throw new DomainError("La fecha inicial no puede ser posterior a la final");
  const spanDays = (startOfBogotaDay(range.to).getTime() - startOfBogotaDay(range.from).getTime()) / 86_400_000;
  if (spanDays > 400) throw new DomainError("El rango máximo es de 400 días");
  return range;
}
