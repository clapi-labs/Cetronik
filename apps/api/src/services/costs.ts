import type { PrismaClient } from "@prisma/client";
import { DomainError, NotFoundError } from "../errors.js";

/**
 * Costos internos de un equipo (repuestos y lo que se gastó en él). El cliente nunca los ve: no entran en ningún aviso
 * ni cotización. Se guardan como gastos del negocio ligados al equipo (`Expense.orderId`), así la contabilidad los resta
 * de los ingresos sin trabajo extra y se puede ver la ganancia real de cada reparación.
 */

export const COST_CATEGORY = "Repuestos";
const peso = (n: number) => `$ ${n.toLocaleString("es-CO")}`;

export interface CostItem {
  id: string;
  concept: string;
  amount: number;
  spentAt: Date;
}

const SELECT = { id: true, concept: true, amount: true, spentAt: true } as const;

async function ownOrderOrThrow(prisma: PrismaClient, tenantId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, tenantId }, select: { id: true } });
  if (!order) throw new NotFoundError("Orden no encontrada");
}

async function ownCostOrThrow(prisma: PrismaClient, tenantId: string, orderId: string, costId: string) {
  const cost = await prisma.expense.findFirst({ where: { id: costId, tenantId, orderId }, select: SELECT });
  if (!cost) throw new NotFoundError("Ese costo no existe en este equipo");
  return cost;
}

export function listCosts(prisma: PrismaClient, tenantId: string, orderId: string): Promise<CostItem[]> {
  return prisma.expense.findMany({ where: { tenantId, orderId }, orderBy: { spentAt: "asc" }, select: SELECT });
}

/** Suma de lo gastado en el equipo. */
export const totalCost = (costs: { amount: number }[]) => costs.reduce((sum, c) => sum + c.amount, 0);

export async function addCost(
  prisma: PrismaClient,
  tenantId: string,
  orderId: string,
  input: { concept: string; amount: number; spentAt?: Date; actorId?: string },
): Promise<CostItem> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new DomainError("El valor debe ser un monto entero mayor a cero (COP)");
  await ownOrderOrThrow(prisma, tenantId, orderId);
  return prisma.$transaction(async (tx) => {
    const cost = await tx.expense.create({
      data: { tenantId, orderId, concept: input.concept, category: COST_CATEGORY, amount: input.amount, spentAt: input.spentAt ?? new Date() },
      select: SELECT,
    });
    await tx.orderEvent.create({ data: { orderId, type: "COST_ADDED", note: `Costo agregado: ${input.concept} (${peso(input.amount)})`, actorId: input.actorId } });
    return cost;
  });
}

export async function updateCost(
  prisma: PrismaClient,
  tenantId: string,
  orderId: string,
  costId: string,
  input: { concept?: string; amount?: number; actorId?: string },
): Promise<CostItem> {
  if (input.amount !== undefined && (!Number.isInteger(input.amount) || input.amount <= 0)) throw new DomainError("El valor debe ser un monto entero mayor a cero (COP)");
  const before = await ownCostOrThrow(prisma, tenantId, orderId, costId);
  return prisma.$transaction(async (tx) => {
    const cost = await tx.expense.update({
      where: { id: costId },
      data: { ...(input.concept !== undefined && { concept: input.concept }), ...(input.amount !== undefined && { amount: input.amount }) },
      select: SELECT,
    });
    await tx.orderEvent.create({
      data: {
        orderId,
        type: "COST_CHANGED",
        note: `Costo cambiado: ${before.concept} (${peso(before.amount)}) → ${cost.concept} (${peso(cost.amount)})`,
        actorId: input.actorId,
      },
    });
    return cost;
  });
}

export async function removeCost(prisma: PrismaClient, tenantId: string, orderId: string, costId: string, actorId?: string): Promise<void> {
  const before = await ownCostOrThrow(prisma, tenantId, orderId, costId);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.expense.deleteMany({ where: { id: costId, tenantId, orderId } });
    if (count === 0) return; // dos toques a la vez: el segundo ya no encuentra nada que borrar
    await tx.orderEvent.create({ data: { orderId, type: "COST_REMOVED", note: `Costo quitado: ${before.concept} (${peso(before.amount)})`, actorId } });
  });
}
