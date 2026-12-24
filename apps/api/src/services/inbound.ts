import type { PrismaClient } from "@prisma/client";
import { normalizePhone } from "../domain/phone.js";
import type { WhatsAppInbound, WhatsAppStatus } from "../webhooks/routes.js";
import type { WhatsAppMediaApi } from "../webhooks/whatsappMedia.js";
import { previewOf, recordMessage, type MessageKind } from "./conversations.js";
import { cleanFileName, fetchPendingMedia } from "./messageMedia.js";
import { quoteAnswerReason } from "./orders.js";
import { noteQuoteAnswer, readQuoteAnswer } from "./quotes.js";
import { inboundPush, type PushMessage } from "./push.js";

/** Lo que dice el mensaje. Lo que no se puede mostrar queda dicho con palabras, para que nunca se pierda. */
function contentOf(msg: WhatsAppInbound): { body: string; kind?: MessageKind } {
  const text = (msg.text ?? msg.buttonText ?? msg.caption)?.trim() ?? "";
  if (msg.type === "reaction") return { body: msg.reaction ? `[Reaccionó con ${msg.reaction}]` : "[Quitó una reacción]" };
  if (msg.place) {
    const { name, address, latitude, longitude } = msg.place;
    return { body: ["📍 Ubicación", name, address, `https://www.google.com/maps?q=${latitude},${longitude}`].filter(Boolean).join("\n") };
  }
  if (msg.contacts?.length) return { body: msg.contacts.map((c) => `👤 ${c.name}${c.phones.length ? `: ${c.phones.join(", ")}` : ""}`).join("\n") };
  if (msg.media) return { body: text, kind: msg.media.kind };
  return { body: text || "[Envió un mensaje que no se puede mostrar aquí]" };
}

/**
 * Un cliente escribió por WhatsApp. Decisión del negocio (2026-12-21): **el sistema no le contesta nada**. El mensaje se
 * guarda en Chats y lo atiende una persona. Si responde «Aprobar» o «Rechazar» queda anotado en la cotización y el chat
 * se pinta de verde o rojo, pero el equipo no cambia de etapa: falta que alguien marque el pago o lo devuelva.
 * Mientras tanto el chat queda en manos de una persona, así que los recordatorios automáticos se retienen.
 *
 * El archivo (foto, audio…) se baja aparte, sin hacer esperar a Meta: devuelve esa tarea para quien quiera esperarla.
 */
export async function receiveWhatsApp(
  prisma: PrismaClient,
  msg: WhatsAppInbound,
  ctx: { tenantId: string },
  opts: { media?: WhatsAppMediaApi | null; log?: (m: string) => void; notify?: (push: PushMessage) => void } = {},
): Promise<{ download: Promise<unknown> }> {
  // Un número que no pasa las reglas de un celular (por ejemplo, un fijo colombiano) igual se recibe tal como llegó.
  const phone = normalizePhone(msg.from, { bare: true }) ?? `+${msg.from}`;
  const { tenantId } = ctx;
  const inChat = { conversation: { tenantId, phone } };

  // Una reacción se ve sobre el mensaje, como en WhatsApp. No pide respuesta.
  if (msg.type === "reaction" && msg.reactionTo) {
    const target = await prisma.message.findFirst({ where: { externalId: msg.reactionTo, ...inChat }, select: { id: true } });
    if (target) {
      await prisma.message.update({ where: { id: target.id }, data: { reactionIn: msg.reaction || null } });
      if (msg.reaction) {
        await prisma.conversation.update({
          where: { tenantId_phone: { tenantId, phone } },
          data: { lastMessageAt: new Date(), lastText: `Reaccionó con ${msg.reaction}`, lastRole: "CUSTOMER", unread: { increment: 1 } },
        });
      }
      return { download: Promise.resolve() };
    }
  }

  const orders = await prisma.order.findMany({
    where: { tenantId, status: { notIn: ["DELIVERED", "RECYCLED"] }, OR: [{ customer: { phone } }, { deliveredByPhone: phone }] },
    select: { id: true, code: true, status: true },
  });
  const customer = await prisma.customer.findFirst({ where: { tenantId, phone }, orderBy: { createdAt: "desc" }, select: { id: true } });
  const replyTo = msg.replyTo ? await prisma.message.findFirst({ where: { externalId: msg.replyTo, ...inChat }, select: { id: true, orderId: true, createdAt: true } }) : null;
  // Con más de un equipo no se adivina de cuál habla.
  // Una respuesta a la cotización es del equipo que la espera: el del mensaje que citó o, si no citó, el único.
  const content = contentOf(msg);
  const answer = content.kind ? null : readQuoteAnswer(content.body);
  const quoted = orders.filter((o) => o.status === "QUOTE_SENT" && (!replyTo?.orderId || o.id === replyTo.orderId));
  const answered = answer && quoted.length === 1 ? quoted[0]! : null;
  const order = answered ?? (orders.length === 1 ? orders[0]! : null);
  const reason =
    order?.status === "QUOTE_SENT"
      ? `Respondió y falta marcar si acepta el precio de ${order.code}`
      : orders.length || customer
        ? "El cliente escribió"
        : "Escribió alguien que no tiene equipos registrados";

  const message = await prisma.$transaction(async (tx) => {
    const noted = answered && answer ? await noteQuoteAnswer(tx, answered.id, answer, replyTo?.createdAt) : false;
    const saved = await recordMessage(tx, {
      tenantId,
      phone,
      customerId: customer?.id,
      role: "CUSTOMER",
      ...content,
      fileName: cleanFileName(msg.media?.name),
      mediaRef: msg.media?.id,
      externalId: msg.id,
      replyToId: replyTo?.id,
      orderId: order?.id,
      needsHelp: true,
      escalationReason: noted ? quoteAnswerReason(answer!, answered!.code) : reason,
    });
    await tx.conversation.update({ where: { tenantId_phone: { tenantId, phone } }, data: { botPaused: true } });
    return saved;
  });

  if (opts.notify) {
    const name = customer ? (await prisma.customer.findUnique({ where: { id: customer.id }, select: { fullName: true } }))?.fullName : undefined;
    opts.notify(inboundPush({ phone, name, text: previewOf(message), answer: answered && answer ? { answer, code: answered.code } : null }));
  }

  const download =
    msg.media && opts.media
      ? fetchPendingMedia(prisma, opts.media, { messageId: message.id, log: opts.log }).catch((e: unknown) =>
          opts.log?.(`Archivo de WhatsApp: ${e instanceof Error ? e.message : String(e)}`),
        )
      : Promise.resolve();
  return { download };
}

/** Los chulitos: enviado, entregado, leído. Los avisos de Meta pueden llegar en desorden, así que nunca se retrocede. */
const NEXT_STATUS: Record<string, { status: string; from: string[] }> = {
  sent: { status: "SENT", from: ["QUEUED"] },
  delivered: { status: "DELIVERED", from: ["QUEUED", "SENT"] },
  read: { status: "READ", from: ["QUEUED", "SENT", "DELIVERED"] },
  failed: { status: "FAILED", from: ["QUEUED", "SENT"] },
};

export async function receiveWhatsAppStatus(prisma: PrismaClient, st: WhatsAppStatus, ctx: { tenantId: string }): Promise<void> {
  const next = NEXT_STATUS[st.status];
  if (!next) return;
  await prisma.message.updateMany({
    where: { externalId: st.id, direction: "OUT", conversation: { tenantId: ctx.tenantId }, status: { in: next.from } },
    data: { status: next.status },
  });
}
