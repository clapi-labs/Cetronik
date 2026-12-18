import type { PrismaClient } from "@prisma/client";

const DAY_MS = 86_400_000;
const BOGOTA_OFFSET_MS = -5 * 3_600_000;

/** Día calendario "YYYY-MM-DD" en hora de Colombia. */
export function bogotaDay(d: Date): string {
  return new Date(d.getTime() + BOGOTA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Inicio (00:00 Colombia) de un día "YYYY-MM-DD". */
export function startOfBogotaDay(day: string): Date {
  return new Date(`${day}T00:00:00-05:00`);
}

export interface DashboardRange {
  from: string; // YYYY-MM-DD, inclusive
  to: string; // YYYY-MM-DD, inclusive
}

export interface Dashboard {
  range: DashboardRange;
  income: { total: number; deposits: number; balances: number };
  expenses: { total: number; byCategory: { category: string; total: number }[] };
  profit: number;
  /** Ganancia real de los equipos que se terminaron en el periodo: precio acordado menos lo gastado en cada uno (repuestos y demás). */
  repairs: {
    price: number;
    costs: number;
    profit: number;
    /** Reparados sin ningún costo anotado: su ganancia puede estar inflada. */
    withoutCosts: number;
    items: { id: string; code: string; deviceType: string; brand: string | null; price: number; costs: number; profit: number; returned: boolean }[];
  };
  repaired: { count: number; byType: { type: string; count: number }[] };
  returned: { count: number };
  delivered: { count: number };
  received: { count: number };
  averageRepairDays: number | null;
  current: {
    byStatus: Record<string, number>;
    awaitingPickup: number;
    pendingDepositsAmount: number;
    pendingDepositsCount: number;
  };
  daily: { day: string; income: number; expenses: number }[];
}

export async function getDashboard(prisma: PrismaClient, tenantId: string, range: DashboardRange): Promise<Dashboard> {
  const start = startOfBogotaDay(range.from);
  const end = new Date(startOfBogotaDay(range.to).getTime() + DAY_MS); // exclusivo

  const [payments, expenses, finished, receivedCount, deliveredCount, active] = await Promise.all([
    prisma.payment.findMany({ where: { order: { tenantId }, paidAt: { gte: start, lt: end } }, select: { kind: true, amount: true, paidAt: true } }),
    prisma.expense.findMany({ where: { tenantId, spentAt: { gte: start, lt: end } }, select: { amount: true, category: true, spentAt: true } }),
    prisma.order.findMany({
      where: { tenantId, finishedAt: { gte: start, lt: end } },
      select: { id: true, code: true, deviceType: true, brand: true, finalPrice: true, receivedAt: true, finishedAt: true },
    }),
    prisma.order.count({ where: { tenantId, receivedAt: { gte: start, lt: end } } }),
    prisma.order.count({ where: { tenantId, deliveredAt: { gte: start, lt: end } } }),
    prisma.order.findMany({
      where: { tenantId, status: { notIn: ["DELIVERED", "RECYCLED"] } },
      select: { status: true, depositAmount: true, depositPaid: true },
    }),
  ]);

  const deposits = sum(payments.filter((p) => p.kind === "DEPOSIT").map((p) => p.amount));
  const balances = sum(payments.filter((p) => p.kind === "BALANCE").map((p) => p.amount));
  const expenseTotal = sum(expenses.map((e) => e.amount));

  const byCategory = new Map<string, number>();
  for (const e of expenses) byCategory.set(e.category ?? "Sin categoría", (byCategory.get(e.category ?? "Sin categoría") ?? 0) + e.amount);

  // "Reparado" = terminó con arreglo; "devuelto" = se devolvió sin reparar (rechazo o sin solución).
  // Se decide por el historial (pasó por RETURN_READY), no por el estado actual: un equipo devuelto
  // que ya fue entregado, con o sin motivo escrito, sigue siendo "devuelto".
  const wasReturned = new Set(
    (await prisma.orderEvent.findMany({ where: { orderId: { in: finished.map((o) => o.id) }, toStatus: "RETURN_READY" }, select: { orderId: true } })).map((e) => e.orderId),
  );
  const repairedOrders = finished.filter((o) => !wasReturned.has(o.id));
  const returnedOrders = finished.filter((o) => wasReturned.has(o.id));
  const byType = new Map<string, number>();
  for (const o of repairedOrders) byType.set(o.deviceType, (byType.get(o.deviceType) ?? 0) + 1);

  // Lo gastado en cada equipo (en cualquier fecha: un repuesto comprado después igual es de ese equipo).
  const orderCosts = new Map<string, number>();
  for (const e of await prisma.expense.findMany({ where: { tenantId, orderId: { in: finished.map((o) => o.id) } }, select: { orderId: true, amount: true } })) {
    orderCosts.set(e.orderId!, (orderCosts.get(e.orderId!) ?? 0) + e.amount);
  }
  const repairItems = finished
    .map((o) => {
      const returned = wasReturned.has(o.id);
      const price = returned ? 0 : (o.finalPrice ?? 0);
      const costs = orderCosts.get(o.id) ?? 0;
      return { id: o.id, code: o.code, deviceType: o.deviceType, brand: o.brand, price, costs, profit: price - costs, returned, at: o.finishedAt!.getTime() };
    })
    .sort((a, b) => b.at - a.at);
  const repairs = {
    price: sum(repairItems.map((i) => i.price)),
    costs: sum(repairItems.map((i) => i.costs)),
    profit: sum(repairItems.map((i) => i.profit)),
    withoutCosts: repairItems.filter((i) => !i.returned && i.costs === 0).length,
    items: repairItems.slice(0, 100).map(({ at: _at, ...i }) => i),
  };

  const days = repairedOrders.map((o) => (o.finishedAt!.getTime() - o.receivedAt.getTime()) / DAY_MS);

  const byStatus: Record<string, number> = {};
  for (const o of active) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
  const pending = active.filter((o) => o.depositAmount && !o.depositPaid);

  // Serie diaria con todos los días del rango, incluso los que no tuvieron movimiento.
  const daily = new Map<string, { income: number; expenses: number }>();
  for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) daily.set(bogotaDay(new Date(t)), { income: 0, expenses: 0 });
  for (const p of payments) daily.get(bogotaDay(p.paidAt))!.income += p.amount;
  for (const e of expenses) daily.get(bogotaDay(e.spentAt))!.expenses += e.amount;

  return {
    range,
    income: { total: deposits + balances, deposits, balances },
    expenses: {
      total: expenseTotal,
      byCategory: [...byCategory].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total),
    },
    profit: deposits + balances - expenseTotal,
    repairs,
    repaired: {
      count: repairedOrders.length,
      byType: [...byType].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
    },
    returned: { count: returnedOrders.length },
    delivered: { count: deliveredCount },
    received: { count: receivedCount },
    averageRepairDays: days.length ? Math.round((sum(days) / days.length) * 10) / 10 : null,
    current: {
      byStatus,
      awaitingPickup: (byStatus.READY ?? 0) + (byStatus.RETURN_READY ?? 0),
      pendingDepositsAmount: sum(pending.map((o) => o.depositAmount!)),
      pendingDepositsCount: pending.length,
    },
    daily: [...daily].map(([day, v]) => ({ day, ...v })),
  };
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
