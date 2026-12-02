/**
 * Máquina de estados de una orden.
 *
 *  Etapa 1  RECEIVED       Recepción; el equipo queda en revisión hasta cotizar.
 *  Etapa 2  QUOTE_SENT     Cotización enviada, esperando respuesta del cliente.
 *           NEGOTIATING    El cliente regatea o no está de acuerdo; Daniel ajusta la cotización.
 *  Etapa 3a IN_REPAIR      Automático al aprobar. Sin avisos ni acciones en Telegram.
 *  Etapa 3b RETURN_READY   Devolución sin reparar (rechazo o sin solución). Listo para retirar.
 *  Etapa 4  READY          Reparado, listo para retirar.
 *  Etapa 5  DELIVERED      Entregado al cliente.
 *           RECYCLED       Nunca fue retirado (cierre tras el recordatorio final).
 */
export const ORDER_STATUSES = [
  "RECEIVED",
  "QUOTE_SENT",
  "NEGOTIATING",
  "IN_REPAIR",
  "RETURN_READY",
  "READY",
  "DELIVERED",
  "RECYCLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  RECEIVED: ["QUOTE_SENT", "RETURN_READY"],
  QUOTE_SENT: ["NEGOTIATING", "IN_REPAIR", "RETURN_READY"],
  NEGOTIATING: ["QUOTE_SENT", "IN_REPAIR", "RETURN_READY"],
  // QUOTE_SENT desde IN_REPAIR: el costo cambió y se pide nueva aprobación.
  IN_REPAIR: ["READY", "RETURN_READY", "QUOTE_SENT"],
  RETURN_READY: ["DELIVERED", "RECYCLED"],
  READY: ["DELIVERED", "RECYCLED"],
  DELIVERED: [],
  RECYCLED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function allowedTransitions(from: OrderStatus): readonly OrderStatus[] {
  return TRANSITIONS[from];
}

/** El equipo sigue en el local, así que su código está ocupado. */
export function isActive(status: OrderStatus): boolean {
  return status !== "DELIVERED" && status !== "RECYCLED";
}

/** "Terminado": el cliente debe recoger el equipo. Dispara los recordatorios de 30 y 60 días. */
export function isAwaitingPickup(status: OrderStatus): boolean {
  return status === "READY" || status === "RETURN_READY";
}

/** Hay una cotización pendiente de respuesta del cliente. */
export function isAwaitingQuoteAnswer(status: OrderStatus): boolean {
  return status === "QUOTE_SENT" || status === "NEGOTIATING";
}
