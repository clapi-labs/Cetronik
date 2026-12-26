import type { Status, Urgency } from "./types";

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
  IN_REPAIR: "En reparación",
  RETURN_READY: "Devolución sin reparar",
  READY: "Listo para retirar",
  DELIVERED: "Entregado",
  RECYCLED: "Reciclado",
};

export type Stage = "review" | "quote" | "repair" | "pickup";
export const STAGES: { id: Stage; label: string; statuses: Status[] }[] = [
  { id: "review", label: "Revisión", statuses: ["RECEIVED"] },
  { id: "quote", label: "Cotización", statuses: ["QUOTE_SENT"] },
  { id: "repair", label: "Reparación", statuses: ["IN_REPAIR"] },
  { id: "pickup", label: "Para retirar", statuses: ["READY", "RETURN_READY"] },
];

/**
 * Atributos del enlace que abre el chat de ese celular; con `text`, el mensaje queda escrito para tocar «enviar».
 * El número del negocio está en WhatsApp **Business**: en Android se pide esa aplicación por su nombre (si no está
 * instalada, Android ofrece instalarla, y nunca sale desde el WhatsApp personal). En iPhone y computador no se puede
 * elegir: se usa `wa.me` y abre el WhatsApp que tenga el equipo.
 */
export function waLink(phone: string, text?: string, userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent) {
  const digits = phone.replace(/\D/g, "");
  const query = text ? `text=${encodeURIComponent(text)}` : "";
  if (/Android/i.test(userAgent)) {
    return { href: `intent://send?phone=${digits}${query ? `&${query}` : ""}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;end` };
  }
  return { href: `https://wa.me/${digits}${query ? `?${query}` : ""}`, target: "_blank", rel: "noopener noreferrer" };
}
export const phoneLabel = (p: string) => p.replace(/^\+57(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

/** "vie 5 dic" para un día AAAA-MM-DD. */
export const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${day}T12:00:00Z`)).replace(".", "");

/** Texto de la etiqueta de urgencia: "Para hoy", "Para mañana", "Vencido · era para el lun 1 dic". */
export function urgencyText(neededBy: string, urgency: Urgency): string {
  if (urgency === "OVERDUE") return `Vencido · era para el ${dayLabel(neededBy)}`;
  if (urgency === "TODAY") return "Para hoy";
  if (neededBy === addDays(todayBogota(), 1)) return "Para mañana";
  return `Para el ${dayLabel(neededBy)}`;
}

/** Texto de un campo de formulario (nunca un archivo ni nulo). */
export function formText(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
}

export const PAYMENT_LABEL: Record<"CASH" | "TRANSFER" | "CARD" | "OTHER", string> = { CASH: "Efectivo", TRANSFER: "Transferencia", CARD: "Tarjeta", OTHER: "Otro" };
/** Número visible de una venta de productos: V-0001. */
export const saleLabel = (n: number) => `V-${String(n).padStart(4, "0")}`;
/** Pesos escritos por la persona ("$ 12.500", "12500") a entero; NaN si no hay dígitos. */
export const parsePesos = (s: string) => (/\d/.test(s) ? Number(s.replace(/\D/g, "")) : NaN);

export const ROLE_LABEL: Record<"OWNER" | "DEV", string> = { OWNER: "Dueño", DEV: "Desarrollador" };

/** Nombre de quien hizo algo desde el portal, o null si fue el bot o el sistema. */
export const whoName = (w: { name: string | null; username: string } | null | undefined) => (w ? (w.name ?? w.username) : null);

export const sizeLabel = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`);
