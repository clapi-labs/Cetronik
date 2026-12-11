import type { PrismaClient } from "@prisma/client";
import { bogotaDay, type DashboardRange } from "../services/dashboard.js";
import { getStoreReport, listSales, PAYMENT_LABEL, saleLabel, type StoreReport } from "../services/store.js";
import { workbook, type Cell } from "./xlsx.js";
import { Doc, LINE, MARGIN, PAGE_W, pesos, trunc } from "./pdf.js";

/**
 * Cierre del almacén para el contador: ventas de productos, costo de lo vendido y ganancia, aparte de la contabilidad
 * de reparaciones (otro archivo, otras cifras). Sin datos de clientes: las ventas del mostrador no los guardan.
 */
export interface StoreExport {
  business: string;
  generatedOn: string;
  report: StoreReport;
  sales: { number: string; day: string; method: string; items: number; total: number; cost: number; voided: boolean }[];
}

export async function buildStoreExport(prisma: PrismaClient, tenantId: string, range: DashboardRange, now = new Date()): Promise<StoreExport> {
  const [report, sales, tenant] = await Promise.all([
    getStoreReport(prisma, tenantId, range),
    listSales(prisma, tenantId, range, null),
    prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } }),
  ]);
  return {
    business: tenant.name,
    generatedOn: bogotaDay(now),
    report,
    sales: [...sales].reverse().map((s) => ({
      number: saleLabel(s.number),
      day: bogotaDay(s.soldAt),
      method: PAYMENT_LABEL[s.paymentMethod],
      items: s.items.reduce((a, i) => a + i.quantity, 0),
      total: s.total,
      cost: s.totalCost,
      voided: s.voidedAt !== null,
    })),
  };
}

export const storeFileName = (r: StoreReport, ext: "xlsx" | "pdf") => `cetronik-almacen-${r.range.from}_${r.range.to}.${ext}`;

/** Filas del resumen (las usan el Excel y el PDF): [texto, valor, ¿es dinero?]. */
function summary(r: StoreReport): [string, number, boolean][] {
  return [
    ["Ventas de productos", r.sales.revenue, true],
    ["Costo de lo vendido", r.sales.cost, true],
    ["Ganancia", r.sales.profit, true],
    ["Número de ventas", r.sales.count, false],
    ["Unidades vendidas", r.sales.units, false],
    ["Ventas anuladas", r.voided.count, false],
    ["Inventario hoy (a costo)", r.inventory.valueAtCost, true],
    ["Inventario hoy (a precio de venta)", r.inventory.valueAtPrice, true],
  ];
}

export function storeToXlsx(x: StoreExport): Buffer {
  const r = x.report;
  const resumen: Cell[][] = [[`${x.business} — Almacén (venta de productos)`], [`Periodo: ${r.range.from} a ${r.range.to}`], [`Generado: ${x.generatedOn}`], [], ["Concepto", "Valor"]];
  const moneyRows = new Set<number>();
  for (const [label, value, isMoney] of summary(r)) {
    if (isMoney) moneyRows.add(resumen.length);
    resumen.push([label, value]);
  }
  if (r.sales.margin !== null) resumen.push(["Margen (%)", r.sales.margin]);
  resumen.push([], ["Por medio de pago", "Total"]);
  const methodHead = resumen.length - 1;
  for (const m of r.byPaymentMethod) {
    moneyRows.add(resumen.length);
    resumen.push([PAYMENT_LABEL[m.method], m.total]);
  }

  const productos: Cell[][] = [
    ["Código", "Producto", "Unidades", "Ventas", "Costo", "Ganancia"],
    ...r.byProduct.map((p): Cell[] => [p.code, p.name, p.units, p.revenue, p.cost, p.profit]),
    [],
    ["Total", "", r.sales.units, r.sales.revenue, r.sales.cost, r.sales.profit],
  ];
  const ventas: Cell[][] = [
    ["Venta", "Fecha", "Pago", "Unidades", "Total", "Costo", "Estado"],
    ...x.sales.map((s): Cell[] => [s.number, s.day, s.method, s.items, s.total, s.cost, s.voided ? "Anulada" : ""]),
  ];
  return workbook([
    { name: "Resumen", rows: resumen, bold: new Set([0, 4, methodHead]), money: (row, c) => c === 1 && moneyRows.has(row), widths: [36, 16] },
    { name: "Por producto", rows: productos, bold: new Set([0, productos.length - 1]), money: (row, c) => c >= 3 && row > 0, widths: [16, 34, 10, 14, 14, 14] },
    { name: "Ventas", rows: ventas, bold: new Set([0]), money: (row, c) => (c === 4 || c === 5) && row > 0, widths: [10, 12, 14, 10, 14, 14, 10] },
  ]);
}

export function storeToPdf(x: StoreExport): Buffer {
  const r = x.report;
  const doc = new Doc();
  const right = PAGE_W - MARGIN;
  doc.text(`${x.business} - Almacén (venta de productos)`, MARGIN, { size: 16, bold: true });
  doc.next();
  doc.text(`Periodo: ${r.range.from} a ${r.range.to}   |   Generado: ${x.generatedOn}`, MARGIN, { size: 9 });
  doc.next(2);
  doc.text("Resumen", MARGIN, { size: 12, bold: true });
  doc.rule();
  doc.next();
  for (const [label, value, isMoney] of summary(r)) {
    const strong = label === "Ganancia";
    doc.text(label, MARGIN, { bold: strong });
    doc.text(isMoney ? pesos(value) : String(value), right, { right: true, bold: strong });
    doc.next();
  }
  if (r.sales.margin !== null) {
    doc.text("Margen", MARGIN);
    doc.text(`${String(r.sales.margin).replace(".", ",")} %`, right, { right: true });
    doc.next();
  }

  if (r.byProduct.length) {
    doc.next();
    doc.ensure(LINE * 4);
    doc.text("Por producto", MARGIN, { size: 12, bold: true });
    doc.rule();
    doc.next();
    const cols = [MARGIN, MARGIN + 250, right - 160, right - 80, right];
    const head = ["Producto", "Unid.", "Ventas", "Costo", "Ganancia"];
    head.forEach((h, i) => doc.text(h, cols[i]!, { bold: true, right: i > 0 }));
    doc.next();
    for (const p of r.byProduct) {
      doc.ensure(LINE);
      doc.text(trunc(p.name, 42), cols[0]!);
      doc.text(String(p.units), cols[1]!, { right: true });
      doc.text(pesos(p.revenue), cols[2]!, { right: true });
      doc.text(pesos(p.cost), cols[3]!, { right: true });
      doc.text(pesos(p.profit), cols[4]!, { right: true });
      doc.next();
    }
    doc.ensure(LINE * 2);
    doc.rule();
    doc.next();
    doc.text("Total", cols[0]!, { bold: true });
    doc.text(String(r.sales.units), cols[1]!, { right: true, bold: true });
    doc.text(pesos(r.sales.revenue), cols[2]!, { right: true, bold: true });
    doc.text(pesos(r.sales.cost), cols[3]!, { right: true, bold: true });
    doc.text(pesos(r.sales.profit), cols[4]!, { right: true, bold: true });
    doc.next();
  }
  return doc.build();
}
