/**
 * «Por enviar»: en modo manual (WHATSAPP_MODE=manual) el número del negocio sigue en la aplicación de WhatsApp
 * Business. El sistema prepara los avisos y una persona los envía desde su WhatsApp con un enlace que abre el chat
 * del cliente con el texto escrito. El portal no puede saber si de verdad se envió: al abrir el enlace se da por
 * enviado, y se puede devolver a la lista.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { DomainError } from "../errors.js";

/** Cuánto se muestra un aviso ya enviado, por si hay que devolverlo a la lista. */
const RECENT = 24 * 3_600_000;

const INCLUDE = {
  conversation: { select: { phone: true, customer: { select: { fullName: true } } } },
  order: { select: { id: true, code: true, deviceType: true, brand: true } },
} satisfies Prisma.MessageInclude;

type Row = Prisma.MessageGetPayload<{ include: typeof INCLUDE }>;

export interface OutboxItem {
  id: string;
  text: string;
  phone: string;
  name: string | null;
  /** Trae una imagen (las fotos del equipo): el enlace de WhatsApp solo lleva texto. */
  photo: boolean;
  createdAt: Date;
  sentAt: Date | null;
  order: { id: string; code: string; deviceType: string; brand: string | null } | null;
}

const toItem = (m: Row): OutboxItem => ({
  id: m.id,
  text: m.body,
  phone: m.conversation!.phone,
  name: m.conversation!.customer?.fullName ?? null,
  photo: m.kind === "image",
  createdAt: m.createdAt,
  sentAt: m.sentAt,
  order: m.order,
});

/** Avisos del sistema de este negocio. Los de clientes anonimizados no tienen a quién enviarse. */
const notices = (tenantId: string): Prisma.MessageWhereInput => ({
  direction: "OUT",
  channel: "WHATSAPP",
  role: "BOT",
  externalId: null,
  conversation: { tenantId, NOT: { phone: { startsWith: "anon:" } } },
});

/** HELD: retenidos porque alguien atendía ese chat en el portal; aquí igual los decide una persona. */
const pending = (tenantId: string): Prisma.MessageWhereInput => ({ ...notices(tenantId), status: { in: ["QUEUED", "HELD"] } });

/** Enviados a mano: tienen quién los envió y no pasaron por la API de Meta. */
const sentByHand = (tenantId: string): Prisma.MessageWhereInput => ({ ...notices(tenantId), status: "SENT", sentById: { not: null } });

export async function listOutbox(prisma: PrismaClient, tenantId: string, opts: { orderId?: string; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const order = opts.orderId ? { orderId: opts.orderId } : {};
  const [waiting, sent] = await Promise.all([
    prisma.message.findMany({ where: { ...pending(tenantId), ...order }, include: INCLUDE, orderBy: { createdAt: "asc" }, take: 200 }),
    prisma.message.findMany({ where: { ...sentByHand(tenantId), ...order, sentAt: { gt: new Date(now.getTime() - RECENT) } }, include: INCLUDE, orderBy: { sentAt: "desc" }, take: 50 }),
  ]);
  return { pending: waiting.map(toItem), sent: sent.map(toItem) };
}

export const countOutbox = (prisma: PrismaClient, tenantId: string) => prisma.message.count({ where: pending(tenantId) });

export async function markSent(prisma: PrismaClient, tenantId: string, id: string, userId: string, now = new Date()): Promise<void> {
  const done = await prisma.message.updateMany({ where: { ...pending(tenantId), id }, data: { status: "SENT", sentAt: now, sentById: userId } });
  // Tocar dos veces (o desde dos aparatos) no es un error: ya quedó enviado.
  if (done.count === 0 && !(await prisma.message.findFirst({ where: { ...sentByHand(tenantId), id }, select: { id: true } }))) {
    throw new DomainError("Ese mensaje ya no está por enviar");
  }
}

/** «No lo envié»: vuelve a la lista. */
export async function restoreOutbox(prisma: PrismaClient, tenantId: string, id: string): Promise<void> {
  const done = await prisma.message.updateMany({ where: { ...sentByHand(tenantId), id }, data: { status: "QUEUED", sentAt: null, sentById: null } });
  if (done.count === 0) throw new DomainError("Ese mensaje no se puede devolver a la lista");
}

export async function discardOutbox(prisma: PrismaClient, tenantId: string, id: string): Promise<void> {
  const done = await prisma.message.updateMany({ where: { ...pending(tenantId), id }, data: { status: "CANCELLED" } });
  if (done.count === 0) throw new DomainError("Ese mensaje ya no está por enviar");
}
