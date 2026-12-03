import type { Customer, Order, OrderStatus } from "@prisma/client";
import { money } from "../messages/templates.js";
import { daysUntil, urgencyOf } from "../domain/urgency.js";
import type { Button } from "./telegram.js";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  RECEIVED: "En revisión",
  QUOTE_SENT: "Cotización enviada",
  IN_REPAIR: "En reparación",
  RETURN_READY: "Listo para devolver sin reparar",
  READY: "Reparado, listo para retirar",
  DELIVERED: "Entregado",
  RECYCLED: "Reciclado",
};

export type OrderWithCustomer = Order & { customer: Customer };

/** 300 123 4567 */
export const prettyPhone = (phone: string) => {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : phone;
};

const dayOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function urgencyMark(order: Pick<Order, "neededBy" | "status">, today: string): string {
  const u = urgencyOf(dayOf(order.neededBy), order.status, today);
  return u === "OVERDUE" ? "🔴" : u === "TODAY" ? "🟠" : u === "SOON" ? "🟡" : "";
}

export function neededText(neededBy: Date | null, today: string): string | null {
  const day = dayOf(neededBy);
  if (!day) return null;
  const d = daysUntil(day, today);
  const label = d < 0 ? `vencido hace ${-d} día${d === -1 ? "" : "s"}` : d === 0 ? "para hoy" : d === 1 ? "para mañana" : `en ${d} días`;
  return `${day} (${label})`;
}

export function orderCard(o: OrderWithCustomer, today: string, paid = 0): string {
  const lines = [
    `${o.code} · ${[o.deviceType, o.brand, o.model].filter(Boolean).join(" ")}`,
    `Cliente: ${o.customer.fullName} · ${prettyPhone(o.customer.phone)}`,
    `Falla: ${o.fault}`,
  ];
  if (o.accessories) lines.push(`Accesorios: ${o.accessories}`);
  if (o.deliveredByName) lines.push(`Lo trajo: ${o.deliveredByName}${o.deliveredByPhone ? ` · ${prettyPhone(o.deliveredByPhone)}` : ""}`);
  lines.push(`Estado: ${STATUS_LABEL[o.status]}`);
  if (o.finalPrice) lines.push(`Precio acordado: ${money(o.finalPrice)}${paid ? ` (pagado ${money(paid)})` : ""}`);
  if (o.depositAmount) lines.push(`Abono: ${money(o.depositAmount)} · ${o.depositPaid ? "recibido" : "pendiente"}`);
  const needed = neededText(o.neededBy, today);
  if (needed && ["RECEIVED", "QUOTE_SENT", "IN_REPAIR"].includes(o.status)) lines.push(`${urgencyMark(o, today)} Lo necesita: ${needed}`.trim());
  if (o.returnReason && o.status === "RETURN_READY") lines.push(`Motivo de devolución: ${o.returnReason}`);
  return lines.join("\n");
}

/** Botones de lo que Daniel puede hacer con la orden según su etapa. */
export function orderButtons(o: Order): Button[][] {
  const a = (text: string, act: string): Button => ({ text, data: `a:${act}:${o.code}` });
  const rows: Button[][] = [];
  switch (o.status) {
    case "RECEIVED":
      rows.push([a("💲 Cotizar", "quote")], [a("↩️ Devolver sin reparar", "return")]);
      break;
    case "QUOTE_SENT":
      rows.push([a("✅ Cliente aprobó", "approve"), a("❌ Cliente rechazó", "reject")], [a("💲 Nueva cotización", "quote")], [a("↩️ Devolver sin reparar", "return")]);
      break;
    case "IN_REPAIR":
      rows.push([a("🔧 Reparado: listo", "ready")], [a("💲 Nueva cotización", "quote"), a("↩️ Devolver", "return")]);
      break;
    case "READY":
    case "RETURN_READY":
      rows.push([a("📦 Entregado", "deliver")]);
      break;
    default:
      return rows;
  }
  if (o.status !== "READY" && o.status !== "RETURN_READY") {
    const second: Button[] = [];
    if (o.depositAmount && !o.depositPaid) second.push(a("✔ Abono recibido", "dpaid"));
    second.push(a("💵 Abono", "deposit"), a("⏰ Fecha límite", "needed"));
    rows.push(second);
  } else rows.push([a("💵 Abono", "deposit")]);
  return rows;
}
