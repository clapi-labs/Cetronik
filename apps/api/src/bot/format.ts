import type { OrderStatus } from "@prisma/client";
import { daysUntil } from "../domain/urgency.js";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  RECEIVED: "en revisión",
  QUOTE_SENT: "con cotización enviada",
  IN_REPAIR: "en reparación",
  RETURN_READY: "listo para devolver sin reparar",
  READY: "reparado, listo para retirar",
  DELIVERED: "entregado",
  RECYCLED: "reciclado",
};

/** 300 123 4567 */
export const prettyPhone = (phone: string) => {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : phone;
};

/** "2026-12-04 (mañana)" */
export function dayText(day: string, today: string): string {
  const d = daysUntil(day, today);
  const label = d < 0 ? `vencido hace ${-d} día${d === -1 ? "" : "s"}` : d === 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`;
  return `${day} (${label})`;
}
