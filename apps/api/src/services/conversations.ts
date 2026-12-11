import type { Conversation, Message, MessageRole, Prisma, PrismaClient } from "@prisma/client";
import { nextBusinessWindow } from "../domain/businessHours.js";
import type { BuiltMessage } from "../messages/templates.js";
import { DomainError, NotFoundError } from "../errors.js";

type Db = PrismaClient | Prisma.TransactionClient;

export interface RecordMessageInput {
  tenantId: string;
  phone: string; // E.164
  customerId?: string | null;
  role: MessageRole;
  body: string;
  template?: string | null;
  orderId?: string | null;
  /** Estado inicial del mensaje saliente. Los entrantes se guardan como RECEIVED. */
  status?: string;
  scheduledAt?: Date;
  /** Solo para mensajes del cliente: si necesita que una persona lo atienda. Por defecto, sí. */
  needsHelp?: boolean;
  escalationReason?: string | null;
  /** Mensajes escritos desde el portal: quién los mandó. */
  sentById?: string;
}

/** Guarda un mensaje en la conversación del cliente (la crea si no existe) y actualiza su resumen. */
export async function recordMessage(db: Db, input: RecordMessageInput): Promise<Message> {
  const now = new Date();
  const conversation = await db.conversation.upsert({
    where: { tenantId_phone: { tenantId: input.tenantId, phone: input.phone } },
    update: {},
    create: { tenantId: input.tenantId, phone: input.phone, customerId: input.customerId ?? null },
  });

  const inbound = input.role === "CUSTOMER";
  const message = await db.message.create({
    data: {
      conversationId: conversation.id,
      orderId: input.orderId ?? null,
      channel: "WHATSAPP",
      direction: inbound ? "IN" : "OUT",
      role: input.role,
      template: input.template ?? null,
      body: input.body,
      status: input.status ?? (inbound ? "RECEIVED" : "QUEUED"),
      scheduledAt: input.scheduledAt ?? now,
      sentAt: inbound ? now : null,
      sentById: input.sentById ?? null,
    },
  });

  const wantsHelp = inbound && (input.needsHelp ?? true);
  await db.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: now,
      lastText: input.body.slice(0, 200),
      lastRole: input.role,
      ...(input.customerId && !conversation.customerId ? { customerId: input.customerId } : {}),
      // Que una persona responda da el chat por atendido.
      ...(wantsHelp ? { needsHelp: true, escalationReason: input.escalationReason ?? "El cliente escribió" } : {}),
      ...(input.role === "AGENT" ? { needsHelp: false, escalationReason: null } : {}),
    },
  });
  return message;
}

/**
 * Aviso al cliente: queda en cola para el momento en que se puede enviar
 * (lunes a viernes, 9:30 a. m. a 6:00 p. m.).
 *
 * Dos tipos:
 * - Aviso de etapa (recibido, cotización, listo, devuelto, entregado): lo provoca Daniel al registrar o
 *   cambiar algo, así que SIEMPRE sale, aunque él esté atendiendo el chat.
 * - Aviso automático (`automatic: true`, p. ej. los recordatorios diarios o de retiro): si una persona está
 *   atendiendo el chat se retiene (HELD) para no pisar la conversación, y sale al devolver el chat al sistema.
 */
export async function queueCustomerNotice(
  db: Db,
  args: { tenantId: string; customerId: string; phone: string; orderId: string; message: BuiltMessage; at?: Date; automatic?: boolean },
): Promise<Message | null> {
  const existing = await db.conversation.findUnique({ where: { tenantId_phone: { tenantId: args.tenantId, phone: args.phone } } });
  const paused = (args.automatic ?? false) && (existing?.botPaused ?? false);
  return recordMessage(db, {
    tenantId: args.tenantId,
    phone: args.phone,
    customerId: args.customerId,
    role: "BOT",
    body: args.message.body,
    template: args.message.template,
    orderId: args.orderId,
    // Un aviso automático con una persona atendiendo queda registrado pero retenido.
    status: paused ? "HELD" : "QUEUED",
    scheduledAt: nextBusinessWindow(args.at ?? new Date()),
  });
}

export interface ConversationListItem {
  id: string;
  phone: string;
  name: string | null;
  lastText: string;
  lastRole: MessageRole;
  lastMessageAt: Date;
  needsHelp: boolean;
  botPaused: boolean;
  escalationReason: string | null;
  orderCodes: string[];
}

/** Bandeja: los chats que piden ayuda o están atendidos por una persona van primero; luego por recencia. */
export async function listConversations(prisma: PrismaClient, tenantId: string): Promise<ConversationListItem[]> {
  const rows = await prisma.conversation.findMany({
    // Los chats de clientes cuyos datos se borraron quedan vacíos: no se muestran.
    where: { tenantId, NOT: { phone: { startsWith: "anon:" } } },
    include: {
      customer: {
        select: {
          fullName: true,
          orders: { where: { status: { notIn: ["DELIVERED", "RECYCLED"] } }, select: { code: true }, orderBy: { receivedAt: "desc" } },
        },
      },
    },
    orderBy: { lastMessageAt: "desc" },
    take: 300,
  });
  const items = rows.map((c) => ({
    id: c.id,
    phone: c.phone,
    name: c.customer?.fullName ?? null,
    lastText: c.lastText,
    lastRole: c.lastRole,
    lastMessageAt: c.lastMessageAt,
    needsHelp: c.needsHelp,
    botPaused: c.botPaused,
    escalationReason: c.escalationReason,
    orderCodes: c.customer?.orders.map((o) => o.code) ?? [],
  }));
  const rank = (c: ConversationListItem) => (c.needsHelp ? 0 : c.botPaused ? 1 : 2);
  return items.sort((a, b) => rank(a) - rank(b) || b.lastMessageAt.getTime() - a.lastMessageAt.getTime());
}

export const THREAD_PAGE = 60;

export async function getThread(prisma: PrismaClient, tenantId: string, conversationId: string, before?: Date) {
  const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!conversation) throw new NotFoundError("Conversación no encontrada");
  const rows = await prisma.message.findMany({
    where: { conversationId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" },
    take: THREAD_PAGE + 1,
    include: { order: { select: { code: true } }, sentBy: { select: { name: true, username: true } } },
  });
  const hasOlder = rows.length > THREAD_PAGE;
  const messages = rows.slice(0, THREAD_PAGE).reverse().map((m) => ({
    id: m.id,
    role: m.role,
    text: m.body,
    status: m.status,
    template: m.template,
    orderCode: m.order?.code ?? null,
    /** Quién lo escribió desde el portal (solo mensajes de una persona). */
    by: m.sentBy ? (m.sentBy.name ?? m.sentBy.username) : null,
    createdAt: m.createdAt,
    scheduledAt: m.scheduledAt,
  }));
  return { messages, hasOlder };
}

/** Una persona toma el chat (se pausan los avisos automáticos), lo devuelve al sistema o lo marca resuelto. */
export async function updateConversation(
  prisma: PrismaClient,
  tenantId: string,
  conversationId: string,
  action: "pause" | "resume" | "resolve",
): Promise<Conversation> {
  const c = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!c) throw new NotFoundError("Conversación no encontrada");
  if (action === "pause") return prisma.conversation.update({ where: { id: c.id }, data: { botPaused: true } });
  if (action === "resume") {
    // Al volver al sistema se liberan los avisos que quedaron retenidos mientras tanto.
    await prisma.message.updateMany({
      where: { conversationId: c.id, status: "HELD" },
      data: { status: "QUEUED", scheduledAt: nextBusinessWindow(new Date()) },
    });
    return prisma.conversation.update({ where: { id: c.id }, data: { botPaused: false, needsHelp: false, escalationReason: null } });
  }
  return prisma.conversation.update({ where: { id: c.id }, data: { needsHelp: false, escalationReason: null } });
}

/** Mensaje escrito por una persona del taller desde el portal. Sale en cuanto el proveedor de WhatsApp esté conectado. */
export async function sendAgentMessage(prisma: PrismaClient, tenantId: string, conversationId: string, text: string, sentById?: string) {
  const body = text.trim();
  if (!body) throw new DomainError("Escribe un mensaje");
  if (body.length > 4000) throw new DomainError("El mensaje es demasiado largo");
  const c = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!c) throw new NotFoundError("Conversación no encontrada");
  return recordMessage(prisma, { tenantId, phone: c.phone, customerId: c.customerId, role: "AGENT", body, sentById });
}
