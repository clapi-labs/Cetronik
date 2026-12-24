/**
 * Envía por WhatsApp los mensajes en cola (avisos del sistema y lo que se escribe en Chats).
 *
 * WhatsApp solo deja mandar texto libre si el cliente escribió en las últimas 24 horas. Fuera de esa ventana
 * solo salen las plantillas aprobadas en Meta, con sus variables en orden: nombre, equipo, código y monto o motivo.
 * Los avisos que esperan un sí o un no salen con botones «Aprobar» y «Rechazar»; en una plantilla, los botones se
 * configuran en Meta.
 * Las fotos, audios, archivos, ubicaciones y reacciones salen igual, también dentro de esa ventana.
 */
import type { Message, PrismaClient } from "@prisma/client";
import { firstName, money } from "../messages/templates.js";
import type { SendResult, WhatsAppPayload, WhatsAppSendApi } from "../webhooks/whatsappSend.js";

const HOUR = 3_600_000;
/** Un mensaje que no pudo salir en este tiempo ya no tiene sentido: queda como fallido. */
export const MAX_DELAY = 6 * HOUR;
const BATCH = 20;

interface OrderData {
  code: string;
  deviceType: string;
  brand: string | null;
  finalPrice: number | null;
  returnReason: string | null;
  customer: { fullName: string };
  quotes: { total: number }[];
  payments: { amount: number }[];
}

/** Plantilla de Meta y sus variables para un aviso, o null si ese mensaje no tiene plantilla. */
export function templateFor(template: string, o: OrderData): { name: string; params: string[] } | null {
  const device = o.deviceType.trim().toLowerCase() + (o.brand ? ` ${o.brand.trim()}` : "");
  const base = [firstName(o.customer.fullName), device, o.code];
  const price = money(o.quotes[0]?.total ?? o.finalPrice ?? 0);
  const balance = (o.finalPrice ?? 0) - o.payments.reduce((sum, p) => sum + p.amount, 0);
  const t = (name: string, extra?: string) => ({ name: `cetronik_${name}`, params: extra === undefined ? base : [...base, extra] });
  switch (template) {
    case "reception":
    case "reception_agreed":
      return t("recepcion");
    case "reception_quote":
    case "quote":
      return t("cotizacion", price);
    case "quote_updated":
      return t("cotizacion_actualizada", price);
    case "quote_reminder":
      return t("recordatorio_cotizacion");
    case "return_rejected":
      return t("devolucion_rechazada");
    case "return_unrepairable":
      return t("devolucion_sin_reparacion", o.returnReason?.trim() || "no fue posible repararlo");
    case "ready":
      return balance > 0 ? t("listo_con_saldo", money(balance)) : t("listo_para_recoger");
    case "pickup_daily":
      return t("listo_para_recoger");
    case "delivered":
      return t("entrega");
    case "pickup_30d":
      return t("recogida_30_dias");
    case "pickup_final":
      return t("ultimo_aviso_60_dias");
    default:
      return null;
  }
}

const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "video/mp4": "mp4", "video/3gpp": "3gp", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/aac": "aac", "audio/amr": "amr", "application/pdf": "pdf", "text/plain": "txt" };

/** El mensaje tal como se escribió en el chat: texto, ubicación o archivo (que primero se sube a Meta). */
async function freeForm(prisma: PrismaClient, api: WhatsAppSendApi, numberId: string, m: Message): Promise<WhatsAppPayload | { failed: SendResult & { ok: false } }> {
  if (m.kind === "location" && m.location) {
    return { type: "location", location: m.location as { latitude: number; longitude: number; name?: string; address?: string } };
  }
  if (!m.kind) return { type: "text", text: { body: m.body } };

  const file = await prisma.messageMedia.findUnique({ where: { messageId: m.id }, select: { data: true, mimeType: true } });
  if (!file) return { failed: { ok: false, retry: false, error: "el archivo ya no está guardado" } };
  const fileName = m.fileName ?? `archivo.${EXTENSION[file.mimeType] ?? "bin"}`;
  const uploaded = await api.upload(numberId, { data: file.data, mimeType: file.mimeType, fileName });
  if (!uploaded.ok) return { failed: uploaded };
  const caption = m.body ? { caption: m.body } : {};
  if (m.kind === "image" || m.kind === "video") return m.kind === "image" ? { type: "image", image: { id: uploaded.id, ...caption } } : { type: "video", video: { id: uploaded.id, ...caption } };
  if (m.kind === "audio" || m.kind === "voice") return { type: "audio", audio: { id: uploaded.id } };
  return { type: "document", document: { id: uploaded.id, filename: fileName, ...caption } };
}

const ASKS_APPROVAL = new Set(["reception_quote", "quote", "quote_updated", "quote_reminder"]);
/** Largo máximo que acepta Meta para el texto de un mensaje con botones. */
const BUTTON_BODY_MAX = 1024;
const button = (id: string, title: string) => ({ type: "reply" as const, reply: { id, title } });

/** El mismo aviso con los botones para responder. Si no se puede (texto muy largo u otro tipo), sale como estaba. */
function withApprovalButtons(payload: WhatsAppPayload, template: string | null): WhatsAppPayload {
  if (!template || !ASKS_APPROVAL.has(template)) return payload;
  const text = payload.type === "text" ? payload.text.body : payload.type === "image" ? payload.image.caption : undefined;
  if (!text || text.length > BUTTON_BODY_MAX) return payload;
  return {
    type: "interactive",
    interactive: {
      type: "button",
      ...(payload.type === "image" ? { header: { type: "image" as const, image: { id: payload.image.id } } } : {}),
      body: { text },
      action: { buttons: [button("APPROVE", "Aprobar"), button("REJECT", "Rechazar")] },
    },
  };
}

/** Reacciones del taller a mensajes del cliente (emoji vacío = quitarla). */
async function dispatchReactions(prisma: PrismaClient, api: WhatsAppSendApi, opts: { tenantId?: string; log?: (message: string) => void }) {
  const pending = await prisma.message.findMany({
    where: { reactionOutPending: true, externalId: { not: null }, conversation: { tenant: { whatsappNumberId: { not: null } }, ...(opts.tenantId ? { tenantId: opts.tenantId } : {}) } },
    take: BATCH,
    include: { conversation: { include: { tenant: { select: { whatsappNumberId: true } } } } },
  });
  for (const m of pending) {
    const result = await api.send(m.conversation!.tenant.whatsappNumberId!, m.conversation!.phone, { type: "reaction", reaction: { message_id: m.externalId!, emoji: m.reactionOut ?? "" } });
    if (!result.ok) opts.log?.(`WhatsApp: no se envió la reacción al mensaje ${m.id}: ${result.error}`);
    // Si el taller cambió el emoji mientras tanto, sigue pendiente.
    if (result.ok || !result.retry) await prisma.message.updateMany({ where: { id: m.id, reactionOut: m.reactionOut }, data: { reactionOutPending: false } });
  }
}

export async function dispatchOutbound(
  prisma: PrismaClient,
  api: WhatsAppSendApi,
  now: Date = new Date(),
  opts: { tenantId?: string; log?: (message: string) => void; onFail?: (tenantId: string, phone: string) => void } = {},
): Promise<void> {
  await dispatchReactions(prisma, api, opts);
  const due = await prisma.message.findMany({
    where: {
      direction: "OUT",
      channel: "WHATSAPP",
      status: "QUEUED",
      externalId: null,
      scheduledAt: { lte: now },
      conversation: { tenant: { whatsappNumberId: { not: null } }, ...(opts.tenantId ? { tenantId: opts.tenantId } : {}) },
    },
    orderBy: { scheduledAt: "asc" },
    take: BATCH,
    include: {
      conversation: { include: { tenant: { select: { whatsappNumberId: true } } } },
      replyTo: { select: { externalId: true } },
      order: {
        include: {
          customer: { select: { fullName: true } },
          quotes: { orderBy: { version: "desc" }, take: 1, select: { total: true } },
          payments: { select: { amount: true } },
        },
      },
    },
  });

  for (const m of due) {
    const fail = async (why: string) => {
      opts.log?.(`WhatsApp: no se envió el mensaje ${m.id}: ${why}`);
      opts.onFail?.(m.conversation!.tenantId, m.conversation!.phone);
      await prisma.message.updateMany({ where: { id: m.id, status: "QUEUED" }, data: { status: "FAILED" } });
    };
    if (now.getTime() - m.scheduledAt.getTime() > MAX_DELAY) {
      await fail("estuvo demasiado tiempo en cola");
      continue;
    }

    const open = await prisma.message.findFirst({
      where: { conversationId: m.conversationId, direction: "IN", createdAt: { gt: new Date(now.getTime() - 24 * HOUR) } },
      select: { id: true },
    });
    const numberId = m.conversation!.tenant.whatsappNumberId!;
    let payload: WhatsAppPayload;
    if (open) {
      const built = await freeForm(prisma, api, numberId, m);
      if ("failed" in built) {
        if (built.failed.retry) opts.log?.(`WhatsApp: se reintentará el mensaje ${m.id}: ${built.failed.error}`);
        else await fail(built.failed.error);
        continue;
      }
      const message = withApprovalButtons(built, m.template);
      payload = m.replyTo?.externalId ? { ...message, context: { message_id: m.replyTo.externalId } } : message;
    } else {
      // Las plantillas aprobadas son solo texto: las fotos de recepción no van con ellas.
      const t = m.template && m.order ? templateFor(m.template, m.order) : null;
      if (!t) {
        await fail("el cliente no ha escrito en las últimas 24 horas y este mensaje no tiene plantilla");
        continue;
      }
      const parameters = t.params.map((text) => ({ type: "text", text }));
      payload = { type: "template", template: { name: t.name, language: { code: "es" }, components: [{ type: "body", parameters }] } };
    }

    // Pudo cancelarse mientras se preparaba (el equipo cambió de etapa).
    if (!(await prisma.message.findFirst({ where: { id: m.id, status: "QUEUED" }, select: { id: true } }))) continue;
    const result = await api.send(numberId, m.conversation!.phone, payload);
    if (result.ok) {
      await prisma.message.update({ where: { id: m.id }, data: { status: "SENT", externalId: result.id, sentAt: now, sentAsTemplate: payload.type === "template" ? payload.template.name : null } });
    } else if (result.retry) {
      opts.log?.(`WhatsApp: se reintentará el mensaje ${m.id}: ${result.error}`);
    } else {
      await fail(result.error);
    }
  }
}
