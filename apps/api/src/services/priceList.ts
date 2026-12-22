import type { PrismaClient } from "@prisma/client";
import { DEFAULT_PRICE_LIST } from "../domain/priceList.js";
import { DomainError, NotFoundError } from "../errors.js";

/**
 * Lista de precios del taller: cuánto se cobra por cada arreglo, agrupado por equipo. Al registrar un equipo se eligen
 * con botones y el precio se llena solo (se puede cambiar en ese equipo sin tocar la lista). Solo el dueño la cambia.
 */

export type PriceInput = { device: string; service: string; price: number; depositPct?: number | null };

const ORDER = [{ sortOrder: "asc" as const }, { device: "asc" as const }, { service: "asc" as const }];

/** Mismo equipo y arreglo aunque cambien mayúsculas o espacios: «ventilador » y «Ventilador» son el mismo botón. */
const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

/**
 * La lista del negocio. La primera vez se carga la lista inicial: una sola vez, aunque dos pantallas la pidan al mismo
 * tiempo (solo una logra marcar `priceListLoaded`). Si el dueño después la vacía, queda vacía.
 */
export async function listPriceItems(prisma: PrismaClient, tenantId: string) {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { priceListLoaded: true } });
  if (tenant && !tenant.priceListLoaded) {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.tenant.updateMany({ where: { id: tenantId, priceListLoaded: false }, data: { priceListLoaded: true } });
      if (claimed.count === 0) return;
      await tx.priceItem.createMany({
        data: DEFAULT_PRICE_LIST.map((p, i) => ({ tenantId, ...p, sortOrder: i + 1 })),
        skipDuplicates: true,
      });
    });
  }
  return prisma.priceItem.findMany({ where: { tenantId }, orderBy: ORDER });
}

async function ensureUnique(prisma: PrismaClient, tenantId: string, device: string, service: string, exceptId?: string) {
  const same = await prisma.priceItem.findFirst({
    where: { tenantId, device: { equals: device, mode: "insensitive" }, service: { equals: service, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (same) throw new DomainError(`«${service}» ya está en la lista de ${device}`);
}

/** El nombre del equipo tal como ya está en la lista (así «ventilador» cae en el grupo «Ventilador»). */
async function canonicalDevice(prisma: PrismaClient, tenantId: string, device: string) {
  const found = await prisma.priceItem.findFirst({ where: { tenantId, device: { equals: device, mode: "insensitive" } }, select: { device: true } });
  return found?.device ?? device;
}

export async function createPriceItem(prisma: PrismaClient, tenantId: string, input: PriceInput) {
  await listPriceItems(prisma, tenantId); // que la lista inicial no llegue después y quede mezclada
  const device = await canonicalDevice(prisma, tenantId, tidy(input.device));
  const service = tidy(input.service);
  await ensureUnique(prisma, tenantId, device, service);
  // Queda al final de su equipo: justo después del último arreglo de ese equipo.
  const last = await prisma.priceItem.findFirst({ where: { tenantId, device }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  let sortOrder: number;
  if (last) {
    sortOrder = last.sortOrder + 1;
    await prisma.priceItem.updateMany({ where: { tenantId, sortOrder: { gte: sortOrder } }, data: { sortOrder: { increment: 1 } } });
  } else {
    const max = await prisma.priceItem.aggregate({ where: { tenantId }, _max: { sortOrder: true } });
    sortOrder = (max._max.sortOrder ?? 0) + 1;
  }
  return prisma.priceItem.create({ data: { tenantId, device, service, price: input.price, depositPct: input.depositPct ?? null, sortOrder } });
}

export async function updatePriceItem(prisma: PrismaClient, tenantId: string, id: string, patch: Partial<PriceInput>) {
  const item = await prisma.priceItem.findFirst({ where: { id, tenantId } });
  if (!item) throw new NotFoundError("Ese precio ya no está en la lista");
  const device = patch.device === undefined ? item.device : await canonicalDevice(prisma, tenantId, tidy(patch.device));
  const service = patch.service === undefined ? item.service : tidy(patch.service);
  if (device !== item.device || service !== item.service) await ensureUnique(prisma, tenantId, device, service, id);
  return prisma.priceItem.update({
    where: { id },
    data: { device, service, ...(patch.price === undefined ? {} : { price: patch.price }), ...(patch.depositPct === undefined ? {} : { depositPct: patch.depositPct }) },
  });
}

export async function deletePriceItem(prisma: PrismaClient, tenantId: string, id: string) {
  const { count } = await prisma.priceItem.deleteMany({ where: { id, tenantId } });
  if (count === 0) throw new NotFoundError("Ese precio ya no está en la lista");
}

/** Precio nuevo al subir o bajar un porcentaje: redondeado a los mil pesos más cercanos, como se cobra en el local. */
export function adjustedPrice(price: number, percent: number): number {
  return Math.max(0, Math.round((price * (100 + percent)) / 100 / 1000) * 1000);
}

/** Sube (o baja, con un porcentaje negativo) todos los precios de la lista, o solo los de un equipo. */
export async function adjustPrices(prisma: PrismaClient, tenantId: string, percent: number, device?: string) {
  const items = await listPriceItems(prisma, tenantId);
  const target = device ? items.filter((i) => i.device === device) : items;
  if (target.length === 0) throw new DomainError(device ? `No hay precios de ${device}` : "La lista de precios está vacía");
  await prisma.$transaction(target.map((i) => prisma.priceItem.update({ where: { id: i.id }, data: { price: adjustedPrice(i.price, percent) } })));
  return prisma.priceItem.findMany({ where: { tenantId }, orderBy: ORDER });
}
