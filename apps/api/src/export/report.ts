import type { PrismaClient } from "@prisma/client";
import { bogotaDay, getDashboard, startOfBogotaDay, type Dashboard, type DashboardRange } from "../services/dashboard.js";

const DAY_MS = 86_400_000;

/**
 * Lo que se entrega al contador: las mismas cifras de Contabilidad más el detalle de ingresos y gastos.
 * No lleva teléfonos ni nombres de clientes: solo el código del equipo para poder rastrear cada movimiento.
 */
export interface Report {
  business: string;
  range: DashboardRange;
  generatedOn: string; // AAAA-MM-DD, hora de Colombia
  summary: Dashboard;
  payments: { day: string; kind: "Abono" | "Saldo"; orderCode: string; amount: number }[];
  expenses: { day: string; concept: string; category: string; amount: number }[];
}

export async function buildReport(prisma: PrismaClient, tenantId: string, range: DashboardRange, now = new Date()): Promise<Report> {
  const start = startOfBogotaDay(range.from);
  const end = new Date(startOfBogotaDay(range.to).getTime() + DAY_MS);
  const [summary, tenant, payments, expenses] = await Promise.all([
    getDashboard(prisma, tenantId, range),
    prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } }),
    prisma.payment.findMany({ where: { order: { tenantId }, paidAt: { gte: start, lt: end } }, orderBy: { paidAt: "asc" }, select: { kind: true, amount: true, paidAt: true, order: { select: { code: true } } } }),
    prisma.expense.findMany({ where: { tenantId, spentAt: { gte: start, lt: end } }, orderBy: { spentAt: "asc" }, select: { concept: true, category: true, amount: true, spentAt: true } }),
  ]);
  return {
    business: tenant.name,
    range,
    generatedOn: bogotaDay(now),
    summary,
    payments: payments.map((p) => ({ day: bogotaDay(p.paidAt), kind: p.kind === "DEPOSIT" ? "Abono" : "Saldo", orderCode: p.order.code, amount: p.amount })),
    expenses: expenses.map((e) => ({ day: bogotaDay(e.spentAt), concept: e.concept, category: e.category ?? "Sin categoría", amount: e.amount })),
  };
}

/** Nombre del archivo: cetronik-contabilidad-2026-12-01_2026-12-08.xlsx */
export const reportFileName = (r: Pick<Report, "range">, ext: "xlsx" | "pdf") => `cetronik-contabilidad-${r.range.from}_${r.range.to}.${ext}`;

/** Filas del resumen, en el orden en que se muestran en pantalla; las usan el Excel y el PDF para no divergir. */
export function summaryRows(r: Report): [string, number][] {
  const d = r.summary;
  return [
    ["Ingresos (abonos + saldos)", d.income.total],
    ["   Abonos", d.income.deposits],
    ["   Saldos al retirar", d.income.balances],
    ["Gastos", d.expenses.total],
    ["Utilidad", d.profit],
    ["Equipos reparados", d.repaired.count],
    ["Equipos devueltos sin reparar", d.returned.count],
    ["Equipos entregados", d.delivered.count],
    ["Equipos recibidos", d.received.count],
  ];
}
