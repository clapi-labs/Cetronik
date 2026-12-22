import type { Prisma, PrismaClient } from "@prisma/client";
import { DomainError, NotFoundError } from "../errors.js";

/**
 * Ley 1581 de 2012 (habeas data). Ver docs/PRIVACIDAD.md:
 * - prueba de la autorización del titular,
 * - consulta de sus datos,
 * - supresión (anonimización) por solicitud o al vencer el plazo de conservación.
 */

type Db = PrismaClient | Prisma.TransactionClient;

/** Versión vigente del texto de autorización (docs/PRIVACIDAD.md §2). Cambiarla cuando cambie el texto. */
export const CONSENT_VERSION = "2026-12";
export const CONSENT_CHANNELS = ["VERBAL_LOCAL", "WHATSAPP", "ESCRITA"] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

export interface ConsentInput {
  channel: ConsentChannel;
  version?: string;
  at?: Date;
}

/** Meses desde el cierre del último equipo tras los cuales se anonimizan los datos del cliente. */
export const RETENTION_MONTHS = 24;

const ANON_NAME = "Titular anonimizado";
const CLOSED = ["DELIVERED", "RECYCLED"] as const;

export async function recordConsent(db: Db, customerId: string, consent: ConsentInput) {
  if (!CONSENT_CHANNELS.includes(consent.channel)) throw new DomainError("Canal de autorización no válido");
  return db.customer.update({
    where: { id: customerId },
    data: { consentAt: consent.at ?? new Date(), consentVersion: consent.version ?? CONSENT_VERSION, consentChannel: consent.channel },
  });
}

/** ¿Otro cliente vigente del negocio usa ese celular? (una familia): su chat no es solo de quien pide sus datos. */
async function sharesPhone(db: Db, tenantId: string, customerId: string, phone: string) {
  return db.customer.findFirst({ where: { tenantId, phone, id: { not: customerId }, anonymizedAt: null }, select: { id: true } });
}

/** Consulta del titular (art. 14): todo lo que el negocio guarda de él, para entregárselo. */
export async function exportCustomerData(prisma: PrismaClient, tenantId: string, customerId: string) {
  const customer = await prisma.customer.findFirst({ where: { id: customerId, tenantId } });
  if (!customer) throw new NotFoundError("Cliente no encontrado");
  const orders = await prisma.order.findMany({
    where: { customerId, tenantId },
    orderBy: { receivedAt: "asc" },
    include: { quotes: { orderBy: { version: "asc" } }, payments: { orderBy: { paidAt: "asc" } }, attachments: { select: { id: true } } },
  });
  const conversations = await prisma.conversation.findMany({ where: { tenantId, OR: [{ customerId }, { phone: customer.phone }] }, select: { id: true, phone: true } });
  // De un chat compartido solo se entrega lo que habla de sus equipos: lo demás puede ser de la otra persona.
  const own: string[] = [];
  for (const c of conversations) if (!(await sharesPhone(prisma, tenantId, customerId, c.phone))) own.push(c.id);
  const messages = await prisma.message.findMany({
    where: { OR: [{ conversationId: { in: own } }, { orderId: { in: orders.map((o) => o.id) } }] },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, direction: true, role: true, body: true, kind: true, fileName: true },
  });
  return {
    generatedAt: new Date(),
    customer: {
      fullName: customer.fullName,
      phone: customer.phone,
      createdAt: customer.createdAt,
      consent: customer.consentAt ? { at: customer.consentAt, version: customer.consentVersion, channel: customer.consentChannel } : null,
    },
    orders: orders.map((o) => ({
      code: o.code,
      status: o.status,
      device: { type: o.deviceType, brand: o.brand, model: o.model, fault: o.fault, accessories: o.accessories },
      deliveredBy: o.deliveredByName ? { name: o.deliveredByName, phone: o.deliveredByPhone } : null,
      receivedAt: o.receivedAt,
      finishedAt: o.finishedAt,
      deliveredAt: o.deliveredAt,
      recycledAt: o.recycledAt,
      quotes: o.quotes.map((q) => ({ version: q.version, total: q.total, status: q.status, sentAt: q.sentAt, clientNote: q.clientNote })),
      payments: o.payments.map((p) => ({ kind: p.kind, amount: p.amount, paidAt: p.paidAt })),
      photos: o.attachments.length,
    })),
    messages: messages.map(({ kind, fileName, ...m }) => ({ ...m, file: kind ? (fileName ?? kind) : null })),
  };
}

/**
 * Supresión (art. 15) o fin del plazo de conservación: borra nombre, celulares, mensajes, notas del cliente y fotos.
 * Se conservan los montos, fechas y tipos de equipo, sin nada que identifique a la persona, para la contabilidad.
 * No se puede mientras tenga equipos en el taller: hay que entregarlos o reciclarlos primero.
 */
export async function anonymizeCustomer(prisma: PrismaClient, tenantId: string, customerId: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({ where: { id: customerId, tenantId } });
    if (!customer) throw new NotFoundError("Cliente no encontrado");
    if (customer.anonymizedAt) return customer;
    const active = await tx.order.count({ where: { customerId, status: { notIn: [...CLOSED] } } });
    if (active) throw new DomainError("El cliente tiene equipos en el taller; se pueden borrar sus datos cuando los retire o se reciclen");

    const orders = await tx.order.findMany({ where: { customerId }, select: { id: true } });
    const orderIds = orders.map((o) => o.id);
    const convs = await tx.conversation.findMany({ where: { tenantId, OR: [{ customerId }, { phone: customer.phone }] }, select: { id: true, phone: true } });

    // Los avisos enviados llevan el nombre del cliente: se borran junto con lo que él escribió.
    await tx.message.deleteMany({ where: { orderId: { in: orderIds } } });
    for (const { id, phone } of convs) {
      const other = await sharesPhone(tx, tenantId, customerId, phone);
      if (other) {
        // El chat sigue siendo de la otra persona: conserva sus mensajes y deja de estar a nombre de quien se borra.
        await tx.conversation.update({ where: { id }, data: { customerId: other.id, lastText: "", escalationReason: null, needsHelp: false } });
      } else {
        await tx.message.deleteMany({ where: { conversationId: id } });
        await tx.conversation.update({ where: { id }, data: { phone: `anon:${id}`, lastText: "", escalationReason: null, needsHelp: false } });
      }
    }
    await tx.order.updateMany({ where: { id: { in: orderIds } }, data: { deliveredByName: null, deliveredByPhone: null } });
    await tx.quote.updateMany({ where: { orderId: { in: orderIds } }, data: { clientNote: null } });
    // TODO(fotos): al guardar fotos en un bucket, borrar también los archivos, no solo el registro.
    await tx.attachment.deleteMany({ where: { orderId: { in: orderIds } } });
    for (const id of orderIds) {
      await tx.orderEvent.create({ data: { orderId: id, type: "NOTE", note: "Datos personales del cliente anonimizados (Ley 1581)" } });
    }
    return tx.customer.update({
      where: { id: customerId },
      data: { fullName: ANON_NAME, phone: `anon:${customerId}`, anonymizedAt: now },
    });
  });
}

/** Clientes cuyo plazo de conservación venció: sin equipos activos y con el último cerrado hace más de RETENTION_MONTHS. */
export async function customersDueForAnonymization(prisma: PrismaClient, tenantId: string | undefined, now = new Date(), months = RETENTION_MONTHS) {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - months);
  const candidates = await prisma.customer.findMany({
    where: {
      ...(tenantId ? { tenantId } : {}),
      anonymizedAt: null,
      createdAt: { lt: cutoff },
      orders: { none: { status: { notIn: [...CLOSED] } } },
    },
    select: { id: true, tenantId: true, orders: { select: { deliveredAt: true, recycledAt: true, receivedAt: true } } },
  });
  return candidates
    .filter((c) => c.orders.every((o) => (o.deliveredAt ?? o.recycledAt ?? o.receivedAt) < cutoff))
    .map((c) => c.id);
}

/** Igual que customersDueForAnonymization pero de todos los negocios a la vez, con su negocio. */
async function dueEverywhere(prisma: PrismaClient, now: Date) {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - RETENTION_MONTHS);
  const rows = await prisma.customer.findMany({
    where: { anonymizedAt: null, createdAt: { lt: cutoff }, orders: { none: { status: { notIn: [...CLOSED] } } } },
    select: { id: true, tenantId: true, orders: { select: { deliveredAt: true, recycledAt: true, receivedAt: true } } },
  });
  return rows.filter((c) => c.orders.every((o) => (o.deliveredAt ?? o.recycledAt ?? o.receivedAt) < cutoff));
}

/**
 * Trabajo automático de conservación: anonimiza a los clientes de todos los negocios cuyo plazo venció.
 * Es idempotente (un cliente ya anonimizado no vuelve a salir) y un fallo con uno no detiene a los demás.
 * Devuelve cuántos clientes se anonimizaron.
 */
export async function runRetention(prisma: PrismaClient, now = new Date(), log?: (m: string) => void): Promise<number> {
  let done = 0;
  for (const c of await dueEverywhere(prisma, now)) {
    try {
      await anonymizeCustomer(prisma, c.tenantId, c.id, now);
      done++;
    } catch (e) {
      log?.(`No se pudo anonimizar al cliente ${c.id}: ${(e as Error).message}`);
    }
  }
  if (done) log?.(`Conservación de datos: ${done} cliente(s) anonimizado(s) por vencer el plazo de ${RETENTION_MONTHS} meses.`);
  return done;
}
