import type { Conversation, Message, MessageRole, Prisma, PrismaClient } from "@prisma/client";
import { nextBusinessWindow } from "../domain/businessHours.js";
import { SHOP_LOCATION, type Place } from "../domain/shop.js";
import type { BuiltMessage } from "../messages/templates.js";
import { DomainError, NotFoundError } from "../errors.js";

type Db = PrismaClient | Prisma.TransactionClient;

/** Qué trae un mensaje además del texto. */
export type MessageKind = "image" | "video" | "audio" | "voice" | "document" | "sticker" | "location";

/** Cómo se ve un mensaje en la lista de chats: igual que en WhatsApp. */
export function previewOf(m: { body: string; kind?: string | null; fileName?: string | null }): string {
  const labels: Record<string, [icon: string, name: string]> = {
    image: ["📷", "Foto"],
    video: ["🎥", "Video"],
    audio: ["🎵", "Audio"],
    voice: ["🎤", "Nota de voz"],
    document: ["📄", m.fileName ?? "Archivo"],
    sticker: ["🏷️", "Sticker"],
    location: ["📍", "Ubicación"],
  };
  const label = m.kind ? labels[m.kind] : undefined;
  // De una ubicación basta el nombre del sitio (la dirección va en la línea de abajo).
  const body = m.kind === "location" ? (m.body.split("\n")[0] ?? "") : m.body;
  return label ? `${label[0]} ${body || label[1]}` : body;
}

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
  kind?: MessageKind;
  fileName?: string | null;
  /** Solo con `kind: "location"`: el sitio que se manda. */
  location?: Place;
  /** Id del mensaje en WhatsApp. */
  externalId?: string;
  /** Id del archivo en Meta, por bajar. */
  mediaRef?: string;
  /** Mensaje del mismo chat al que responde. */
  replyToId?: string;
}

/** Guarda un mensaje en la conversación del cliente (la crea si no existe) y actualiza su resumen. */
export async function recordMessage(db: Db, input: RecordMessageInput): Promise<Message> {
  const now = new Date();
  const conversation = await db.conversation.upsert({
    where: { tenantId_phone: { tenantId: input.tenantId, phone: input.phone } },
    update: {},
    create: { tenantId: input.tenantId, phone: input.phone, customerId: input.customerId ?? null },
  });

  if (input.replyToId && !(await db.message.findFirst({ where: { id: input.replyToId, conversationId: conversation.id }, select: { id: true } }))) {
    throw new NotFoundError("El mensaje al que respondes ya no está en este chat");
  }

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
      kind: input.kind ?? null,
      fileName: input.fileName ?? null,
      ...(input.location ? { location: input.location } : {}),
      externalId: input.externalId ?? null,
      mediaRef: input.mediaRef ?? null,
      replyToId: input.replyToId ?? null,
    },
  });

  const wantsHelp = inbound && (input.needsHelp ?? true);
  await db.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: now,
      lastText: previewOf(input).slice(0, 200),
      lastRole: input.role,
      ...(input.customerId && !conversation.customerId ? { customerId: input.customerId } : {}),
      // Que una persona responda da el chat por atendido.
      ...(wantsHelp ? { needsHelp: true, escalationReason: input.escalationReason ?? "El cliente escribió" } : {}),
      ...(input.role === "AGENT" ? { needsHelp: false, escalationReason: null, unread: 0 } : {}),
      ...(inbound ? { unread: { increment: 1 } } : {}),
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
  /** Todas las personas registradas con ese celular. */
  names: string[];
  lastText: string;
  lastRole: MessageRole;
  lastMessageAt: Date;
  needsHelp: boolean;
  botPaused: boolean;
  escalationReason: string | null;
  unread: number;
  orderCodes: string[];
  /** Respondió una cotización y el equipo aún no avanza: pinta el chat de verde o rojo. */
  quoteAnswer: { status: "APPROVED" | "REJECTED"; orderId: string; code: string } | null;
}

const RECENT_CHATS = 300;
const plain = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Chats que se piden aunque no estén entre los recientes. */
export interface ChatLookup {
  /** Lo que se escribió en el buscador: nombre, celular, código de un equipo en el taller o el último mensaje. */
  q?: string;
  /** «Abrir chat» desde un equipo. */
  tel?: string;
  /** El que está abierto en la pantalla. */
  id?: string;
}

/**
 * Bandeja: primero los que esperan respuesta y luego por recencia, como en WhatsApp. Trae los más recientes y, además,
 * todos los que esperan respuesta o tienen algo sin leer y los que se buscan: ningún chat viejo queda inalcanzable.
 */
export async function listConversations(prisma: PrismaClient, tenantId: string, find: ChatLookup = {}): Promise<ConversationListItem[]> {
  // Los chats de clientes cuyos datos se borraron quedan vacíos: no se muestran.
  const visible: Prisma.ConversationWhereInput = { tenantId, NOT: { phone: { startsWith: "anon:" } } };
  const include = { customer: { select: { fullName: true } } };
  const also: Prisma.ConversationWhereInput[] = [{ needsHelp: true }, { unread: { gt: 0 } }];
  // Los que tienen una cotización respondida y sin resolver.
  const waiting = await prisma.order.findMany({
    where: { tenantId, status: "QUOTE_SENT" },
    select: { id: true, code: true, deliveredByPhone: true, customer: { select: { phone: true } }, quotes: { orderBy: { version: "desc" }, take: 1, select: { status: true, answeredAt: true } } },
  });
  const answers = new Map<string, NonNullable<ConversationListItem["quoteAnswer"]>>();
  const answeredAt = (o: (typeof waiting)[number]) => o.quotes[0]?.answeredAt?.getTime() ?? 0;
  // Con varios equipos manda la respuesta más reciente.
  for (const o of [...waiting].sort((a, b) => answeredAt(a) - answeredAt(b))) {
    const status = o.quotes[0]?.status;
    if (status !== "APPROVED" && status !== "REJECTED") continue;
    for (const phone of [o.customer.phone, o.deliveredByPhone]) if (phone) answers.set(phone, { status, orderId: o.id, code: o.code });
  }
  if (answers.size) also.push({ phone: { in: [...answers.keys()] } });
  if (find.tel) also.push({ phone: find.tel });
  if (find.id) also.push({ id: find.id });
  const q = plain(find.q?.trim() ?? "");
  if (q) {
    // Sin importar tildes: los nombres se comparan aquí (son unos miles y solo al buscar).
    const people = await prisma.customer.findMany({ where: { tenantId, anonymizedAt: null }, select: { phone: true, fullName: true } });
    const byCode = await prisma.order.findMany({
      where: { tenantId, status: { notIn: ["DELIVERED", "RECYCLED"] }, code: { contains: q, mode: "insensitive" } },
      select: { customer: { select: { phone: true } } },
    });
    const phones = new Set([...people.filter((p) => plain(p.fullName).includes(q)).map((p) => p.phone), ...byCode.map((o) => o.customer.phone)]);
    also.push({ phone: { in: [...phones].slice(0, 500) } }, { lastText: { contains: find.q!.trim(), mode: "insensitive" } });
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 3 && /^[\d\s+()-]+$/.test(q)) also.push({ phone: { contains: digits } });
  }
  const [recent, more] = await Promise.all([
    prisma.conversation.findMany({ where: visible, include, orderBy: { lastMessageAt: "desc" }, take: RECENT_CHATS }),
    prisma.conversation.findMany({ where: { ...visible, OR: also }, include, orderBy: { lastMessageAt: "desc" }, take: RECENT_CHATS }),
  ]);
  const rows = [...new Map([...recent, ...more].map((c) => [c.id, c])).values()];

  // Un celular puede ser de varias personas: el chat es uno solo y muestra los equipos de todas.
  const people = await prisma.customer.findMany({
    where: { tenantId, phone: { in: rows.map((c) => c.phone) } },
    select: { phone: true, fullName: true, orders: { where: { status: { notIn: ["DELIVERED", "RECYCLED"] } }, select: { code: true, receivedAt: true } } },
  });
  const byPhone = new Map<string, typeof people>();
  for (const p of people) byPhone.set(p.phone, [...(byPhone.get(p.phone) ?? []), p]);

  const items = rows.map((c) => {
    const owners = byPhone.get(c.phone) ?? [];
    return {
      id: c.id,
      phone: c.phone,
      name: c.customer?.fullName ?? null,
      names: owners.map((p) => p.fullName),
      lastText: c.lastText,
      lastRole: c.lastRole,
      lastMessageAt: c.lastMessageAt,
      needsHelp: c.needsHelp,
      botPaused: c.botPaused,
      escalationReason: c.escalationReason,
      unread: c.unread,
      quoteAnswer: answers.get(c.phone) ?? null,
      orderCodes: owners.flatMap((p) => p.orders).sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime()).map((o) => o.code),
    };
  });
  return items.sort((a, b) => Number(b.needsHelp) - Number(a.needsHelp) || b.lastMessageAt.getTime() - a.lastMessageAt.getTime());
}

export const THREAD_PAGE = 60;
/** Intentos de bajar un archivo de WhatsApp (services/messageMedia.ts). */
export const MAX_MEDIA_ATTEMPTS = 5;
/** WhatsApp solo deja escribir libremente hasta 24 horas después del último mensaje del cliente. */
const WINDOW_MS = 24 * 3_600_000;

export async function getThread(prisma: PrismaClient, tenantId: string, conversationId: string, before?: Date) {
  const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!conversation) throw new NotFoundError("Conversación no encontrada");
  const rows = await prisma.message.findMany({
    where: { conversationId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" },
    take: THREAD_PAGE + 1,
    include: { order: { select: { code: true } }, sentBy: { select: { name: true, username: true } }, media: { select: { id: true, mimeType: true, sizeBytes: true } }, replyTo: { select: { id: true, role: true, body: true, kind: true, fileName: true } } },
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
    kind: m.kind,
    preview: previewOf(m).slice(0, 200),
    fileName: m.fileName,
    /** Sitio de un mensaje de ubicación. */
    location: m.kind === "location" ? (m.location as Place | null) : null,
    /** Archivo del mensaje (se pide aparte en /messages/files/:id). */
    media: m.media,
    /** El archivo no se pudo bajar de WhatsApp y ya no se va a reintentar. */
    mediaFailed: m.mediaRef !== null && !m.media && m.mediaAttempts >= MAX_MEDIA_ATTEMPTS,
    replyTo: m.replyTo ? { id: m.replyTo.id, role: m.replyTo.role, text: previewOf(m.replyTo).slice(0, 200) } : null,
    reactionIn: m.reactionIn,
    reactionOut: m.reactionOut,
    /** Solo se puede reaccionar a lo que llegó de verdad por WhatsApp. */
    canReact: m.role === "CUSTOMER" && m.externalId !== null,
    createdAt: m.createdAt,
    scheduledAt: m.scheduledAt,
  }));
  const lastIn = await prisma.message.findFirst({ where: { conversationId, direction: "IN" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  /** Hasta cuándo le llega al cliente lo que se escriba a mano; null si nunca ha escrito. */
  const openUntil = lastIn ? new Date(lastIn.createdAt.getTime() + WINDOW_MS) : null;
  return { messages, hasOlder, openUntil };
}

const isEmoji = (v: string) => v.length <= 16 && /^\p{Extended_Pictographic}(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f)*$/u.test(v);

/** Reacciona a un mensaje del cliente con un emoji (vacío = quitar la reacción). Queda por enviar, como los mensajes. */
export async function reactToMessage(prisma: PrismaClient, tenantId: string, messageId: string, emoji: string): Promise<void> {
  if (emoji && !isEmoji(emoji)) throw new DomainError("Elige un solo emoji");
  const { count } = await prisma.message.updateMany({
    where: { id: messageId, role: "CUSTOMER", externalId: { not: null }, conversation: { tenantId } },
    data: { reactionOut: emoji || null, reactionOutPending: true },
  });
  if (!count) throw new NotFoundError("Mensaje no encontrado");
}

/** Una persona toma el chat (se pausan los avisos automáticos), lo devuelve al sistema o lo marca resuelto. */
export async function updateConversation(
  prisma: PrismaClient,
  tenantId: string,
  conversationId: string,
  action: "pause" | "resume" | "resolve" | "read" | "unread",
): Promise<Conversation> {
  const c = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!c) throw new NotFoundError("Conversación no encontrada");
  if (action === "read") return prisma.conversation.update({ where: { id: c.id }, data: { unread: 0 } });
  if (action === "unread") return prisma.conversation.update({ where: { id: c.id }, data: { unread: Math.max(1, c.unread) } });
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
export async function sendAgentMessage(prisma: PrismaClient, tenantId: string, conversationId: string, text: string, sentById?: string, replyToId?: string) {
  const body = text.trim();
  if (!body) throw new DomainError("Escribe un mensaje");
  if (body.length > 4000) throw new DomainError("El mensaje es demasiado largo");
  const c = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!c) throw new NotFoundError("Conversación no encontrada");
  return recordMessage(prisma, { tenantId, phone: c.phone, customerId: c.customerId, role: "AGENT", body, sentById, replyToId });
}

/**
 * Le manda al cliente la ubicación del local: en WhatsApp le llega como mapa, con el nombre y la dirección debajo.
 * El texto guardado (nombre y dirección) es lo que se ve en la bandeja y lo que se copia.
 */
export async function sendShopLocation(prisma: PrismaClient, tenantId: string, conversationId: string, sentById?: string, replyToId?: string) {
  const c = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!c) throw new NotFoundError("Conversación no encontrada");
  const place: Place = { ...SHOP_LOCATION };
  return recordMessage(prisma, {
    tenantId,
    phone: c.phone,
    customerId: c.customerId,
    role: "AGENT",
    kind: "location",
    body: `${place.name}\n${place.address}`,
    location: place,
    sentById,
    replyToId,
  });
}
