/**
 * Textos de los avisos por WhatsApp. Tono formal, sin exagerar: claro, corto y amable.
 * La etapa de reparación no genera aviso (decisión del negocio).
 * Cada plantilla devuelve su clave (para registrar qué se envió) y el texto.
 */
const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
export const money = (n: number) => cop.format(n);

export const SCHEDULE_TEXT = "de lunes a viernes, de 9:30 a. m. a 6:00 p. m.";

export interface MessageContext {
  customerName: string;
  code: string;
  deviceType: string;
  brand?: string | null;
}

export interface BuiltMessage {
  template: string;
  body: string;
}

/** "María Fernanda Gómez" -> "María". */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

/** "Lavadora Samsung" o solo "Lavadora" si no hay marca. */
function device(c: MessageContext): string {
  const type = c.deviceType.trim().toLowerCase();
  return c.brand ? `${type} ${c.brand.trim()}` : type;
}

const hello = (c: MessageContext) => `Hola ${firstName(c.customerName)}`;

export function receptionMessage(c: MessageContext): BuiltMessage {
  return {
    template: "reception",
    body:
      `${hello(c)}, recibimos tu ${device(c)} en Cetronik. Tu código de orden es *${c.code}*.\n` +
      `Lo revisaremos y te enviaremos la cotización por este medio.`,
  };
}

/**
 * Recepción cuando el precio ya se habló en el local. Si el cliente ya aceptó, solo se confirma;
 * si falta su respuesta, se le pide aprobar o rechazar (igual que una cotización).
 */
export function receptionPriceMessage(c: MessageContext, p: { total: number; accepted: boolean }): BuiltMessage {
  const head = `${hello(c)}, recibimos tu ${device(c)} en Cetronik. Tu código de orden es *${c.code}*.\n`;
  if (p.accepted) {
    return { template: "reception_agreed", body: head + `Quedó acordada la reparación por *${money(p.total)}*. Te avisaremos por este medio cuando esté lista.` };
  }
  return {
    template: "reception_quote",
    body: head + `El valor de la reparación es *${money(p.total)}*. ¿Deseas aprobarla? Respóndenos *Aprobar* o *Rechazar*. Si tienes dudas, escríbenos y te atendemos.`,
  };
}

export function quoteMessage(c: MessageContext, q: { laborCost: number; partsCost: number; total: number; version: number }): BuiltMessage {
  const lines = [
    `${hello(c)}, ya revisamos tu ${device(c)} (*${c.code}*).`,
    q.version > 1 ? `El valor actualizado de la reparación es *${money(q.total)}*.` : `El valor de la reparación es *${money(q.total)}*.`,
    ``,
    `¿Deseas aprobarla? Respóndenos *Aprobar* o *Rechazar*. Si la apruebas, cuéntanos si prefieres pagar ahora o al recoger tu equipo. Si tienes dudas, escríbenos y te atendemos.`,
  ];
  return { template: q.version > 1 ? "quote_updated" : "quote", body: lines.join("\n") };
}

export function quoteReminderMessage(c: MessageContext): BuiltMessage {
  return {
    template: "quote_reminder",
    body:
      `${hello(c)}, te recordamos que tienes pendiente la cotización de tu ${device(c)} (*${c.code}*). ` +
      `Respóndenos *Aprobar* o *Rechazar* para continuar.`,
  };
}

export function returnMessage(c: MessageContext, rejectedByCustomer: boolean, reason?: string | null): BuiltMessage {
  const why = rejectedByCustomer
    ? `Quedamos atentos a tu decisión sobre la cotización, así que dejamos tu equipo listo para que lo recojas sin reparar.`
    : `Lamentablemente no fue posible repararlo${reason ? `: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}` : ""}.`;
  return {
    template: rejectedByCustomer ? "return_rejected" : "return_unrepairable",
    body: `${hello(c)}, sobre tu ${device(c)} (*${c.code}*): ${why}\nPuedes pasar a recogerlo ${SCHEDULE_TEXT}`,
  };
}

export function readyMessage(c: MessageContext, pending: number): BuiltMessage {
  const pay = pending > 0 ? ` Saldo por pagar: ${money(pending)}.` : "";
  return {
    template: "ready",
    body: `${hello(c)}, tu ${device(c)} (*${c.code}*) ya está reparado y listo para recoger.${pay}\nTe esperamos ${SCHEDULE_TEXT}`,
  };
}

export function deliveredMessage(c: MessageContext): BuiltMessage {
  return {
    template: "delivered",
    body: `${hello(c)}, registramos la entrega de tu ${device(c)} (*${c.code}*). Gracias por confiar en Cetronik; quedamos a tu disposición.`,
  };
}

export function pickupDailyMessage(c: MessageContext): BuiltMessage {
  return {
    template: "pickup_daily",
    body: `${hello(c)}, te recordamos que tu ${device(c)} (*${c.code}*) ya está listo para que lo recojas. Puedes pasar ${SCHEDULE_TEXT}`,
  };
}

export function pickupReminderMessage(c: MessageContext): BuiltMessage {
  return {
    template: "pickup_30d",
    body: `${hello(c)}, tu ${device(c)} (*${c.code}*) lleva 30 días en nuestro taller esperando a que lo recojas. Puedes pasar ${SCHEDULE_TEXT}`,
  };
}

export function pickupFinalMessage(c: MessageContext): BuiltMessage {
  return {
    template: "pickup_final",
    body:
      `${hello(c)}, este es nuestro último aviso: tu ${device(c)} (*${c.code}*) lleva 60 días en el taller. ` +
      `Si no lo recoges en las próximas 24 horas, pasará a reciclaje. Puedes pasar ${SCHEDULE_TEXT}`,
  };
}
