import type { Status } from "./types";

const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
export const money = (n: number) => cop.format(n);

/** Versión corta para ejes y tarjetas pequeñas: $1,2 M / $350 mil. */
export function moneyShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1_000_000) return `${sign}$${(a / 1_000_000).toFixed(1).replace(".", ",")} M`;
  if (a >= 1_000) return `${sign}$${Math.round(a / 1_000)} mil`;
  return `${sign}$${a}`;
}

const TZ = "America/Bogota";
export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
export const dateOnly = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

export function daysSince(iso: string, now = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}
export const daysLabel = (d: number) => (d === 0 ? "hoy" : d === 1 ? "hace 1 día" : `hace ${d} días`);

/** Día de hoy en Colombia, AAAA-MM-DD. */
export const todayBogota = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const STATUS_LABEL: Record<Status, string> = {
  RECEIVED: "En revisión",
  QUOTE_SENT: "Cotización enviada",
  NEGOTIATING: "Negociando precio",
  IN_REPAIR: "En reparación",
  RETURN_READY: "Devolución sin reparar",
  READY: "Listo para retirar",
  DELIVERED: "Entregado",
  RECYCLED: "Reciclado",
};

export type Stage = "review" | "quote" | "repair" | "pickup";
export const STAGES: { id: Stage; label: string; statuses: Status[] }[] = [
  { id: "review", label: "Revisión", statuses: ["RECEIVED"] },
  { id: "quote", label: "Cotización", statuses: ["QUOTE_SENT", "NEGOTIATING"] },
  { id: "repair", label: "Reparación", statuses: ["IN_REPAIR"] },
  { id: "pickup", label: "Para retirar", statuses: ["READY", "RETURN_READY"] },
];

export const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;
export const phoneLabel = (p: string) => p.replace(/^\+57(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
