import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";
import { getDashboard } from "./services/dashboard.js";
import { buildReport } from "./export/report.js";
import { reportToXlsx } from "./export/xlsx.js";
import { pesos, reportToPdf } from "./export/pdf.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const RANGE = { from: "2020-01-01", to: "2099-12-31" };
let app: FastifyInstance;
let ip = 0;

/** Lector mínimo de zip «store» (el que genera el exportador): nombre → contenido. */
function unzip(buf: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const name = buf.subarray(p + 30, p + 30 + nameLen).toString("utf8");
    files[name] = buf.subarray(p + 30 + nameLen, p + 30 + nameLen + size).toString("utf8");
    p += 30 + nameLen + size;
  }
  return files;
}
/** Valores numéricos de una columna de la hoja (sin la fila de encabezado). */
const column = (sheet: string, letter: string) =>
  [...sheet.matchAll(/<c r="([A-Z])(\d+)"[^>]*><v>([^<]+)<\/v>/g)].filter((m) => m[1] === letter && m[2] !== "1").map((m) => Number(m[3]));

async function seed() {
  const t = await prisma.tenant.create({ data: { name: `Taller Ñandú & <Co> ${suffix}` } });
  const deliver = async (type: string, price: number, deposit?: number, expenseless = true) => {
    const o = await createOrder(prisma, { tenantId: t.id, customer: { fullName: "Ana Maria Lopez", phone: "3001234567" }, device: { type, brand: "LG", fault: "x" }, deposit: deposit ? { amount: deposit, paid: true } : undefined });
    await sendQuote(prisma, o.id, { laborCost: price, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    return expenseless && o;
  };
  await deliver("Lavadora", 100000, 30000);
  await deliver("Nevera", 250500);
  await prisma.expense.createMany({
    data: [
      { tenantId: t.id, concept: "Soldadura (estaño) \\ 50%", category: "Insumos", amount: 40000 },
      { tenantId: t.id, concept: "Repuesto: bomba", category: "Repuestos", amount: 65250 },
      { tenantId: t.id, concept: "Sin categoría", amount: 1000 },
    ],
  });
  return t.id;
}

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "e".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("exportar la contabilidad", () => {
  it("el Excel trae exactamente los totales del panel", async () => {
    const tenantId = await seed();
    const dash = await getDashboard(prisma, tenantId, RANGE);
    const report = await buildReport(prisma, tenantId, RANGE);
    const files = unzip(reportToXlsx(report));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml", "xl/worksheets/sheet3.xml"]));

    const ingresos = column(files["xl/worksheets/sheet2.xml"]!, "D");
    const gastos = column(files["xl/worksheets/sheet3.xml"]!, "D");
    // Cada hoja: los movimientos y, al final, su total; el total debe ser la suma de lo de arriba y coincidir con el panel.
    expect(ingresos.slice(0, -1).reduce((a, b) => a + b, 0)).toBe(dash.income.total);
    expect(ingresos.at(-1)).toBe(dash.income.total);
    expect(gastos.slice(0, -1).reduce((a, b) => a + b, 0)).toBe(dash.expenses.total);
    expect(gastos.at(-1)).toBe(dash.expenses.total);
    expect(dash.profit).toBe(dash.income.total - dash.expenses.total);

    const resumen = column(files["xl/worksheets/sheet1.xml"]!, "B");
    expect(resumen.slice(0, 5)).toEqual([dash.income.total, dash.income.deposits, dash.income.balances, dash.expenses.total, dash.profit]);
    expect(dash.income.total).toBe(350500);
    expect(dash.profit).toBe(350500 - 106250);
  });

  it("escapa los caracteres especiales y no lleva teléfonos ni nombres de clientes", async () => {
    const tenantId = await seed();
    const report = await buildReport(prisma, tenantId, RANGE);
    const all = Object.values(unzip(reportToXlsx(report))).join("\n");
    expect(all).toContain("Taller Ñandú &amp; &lt;Co&gt;");
    expect(all).not.toMatch(/3001234567|Ana Maria|Lopez/);
    const pdf = reportToPdf(report).toString("latin1");
    expect(pdf).not.toMatch(/3001234567|Ana Maria|Lopez/);
  });

  it("el PDF es un PDF válido con los totales en pesos y con tildes", async () => {
    const tenantId = await seed();
    const report = await buildReport(prisma, tenantId, RANGE);
    const pdf = reportToPdf(report);
    const text = pdf.toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain(pesos(350500));
    expect(text).toContain("Utilidad");
    expect(text).toContain("\\(estaño\\) \\\\ 50%"); // paréntesis y barra escapados; la «ñ» en WinAnsi (un byte)
    // Los offsets de la tabla xref apuntan a «N 0 obj».
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o, o + 8)).toBe(`${i + 1} 0 obj\n`.slice(0, 8)));
  });

  it("un periodo largo pagina el PDF sin perder filas", async () => {
    const t = await prisma.tenant.create({ data: { name: `pdf-largo-${suffix}` } });
    await prisma.expense.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ tenantId: t.id, concept: `Gasto ${i}`, category: "Varios", amount: 1000 + i })) });
    const report = await buildReport(prisma, t.id, RANGE);
    const text = reportToPdf(report).toString("latin1");
    expect(text.match(/\/Type \/Page /g)!.length).toBeGreaterThan(1);
    expect(text).toContain("Gasto 119");
    expect(text).toContain(pesos(120 * 1000 + (119 * 120) / 2));
  });

  it("pesos formatea con puntos de miles", () => {
    expect([pesos(0), pesos(999), pesos(1000), pesos(1234567), pesos(-5000)]).toEqual(["$0", "$999", "$1.000", "$1.234.567", "-$5.000"]);
  });
});

describe("GET /dashboard/export", () => {
  async function login() {
    const t = await prisma.tenant.create({ data: { name: `exp-${suffix}-${++ip}` } });
    const username = `exp_${suffix}_${ip}`;
    await prisma.user.create({ data: { username, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
    const remoteAddress = `10.7.${++ip}.1`;
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: "clave-segura-123" }, remoteAddress });
    return { id: t.id, headers: { cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}` }, remoteAddress };
  }

  it("sin sesión → 401", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/export?format=pdf" })).statusCode).toBe(401);
  });

  it("descarga xlsx y pdf con el nombre del periodo, y rechaza lo inválido", async () => {
    const b = await login();
    await prisma.expense.create({ data: { tenantId: b.id, concept: "Cinta", amount: 5000 } });
    const opts = { headers: b.headers, remoteAddress: b.remoteAddress };
    const x = await app.inject({ method: "GET", url: "/dashboard/export?format=xlsx&from=2026-01-01&to=2026-12-31", ...opts });
    expect(x.statusCode).toBe(200);
    expect(x.headers["content-type"]).toContain("spreadsheetml.sheet");
    expect(x.headers["content-disposition"]).toBe('attachment; filename="cetronik-contabilidad-2026-01-01_2026-12-31.xlsx"');
    expect(x.rawPayload.subarray(0, 2).toString()).toBe("PK");
    const p = await app.inject({ method: "GET", url: "/dashboard/export?format=pdf", ...opts });
    expect(p.statusCode).toBe(200);
    expect(p.headers["content-type"]).toBe("application/pdf");
    expect(p.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
    for (const q of ["", "?format=doc", "?format=pdf&from=2026-02-30", "?format=pdf&from=2026-05-01&to=2026-01-01", "?format=pdf&from=2020-01-01&to=2026-01-01"]) {
      expect((await app.inject({ method: "GET", url: `/dashboard/export${q}`, ...opts })).statusCode, q).toBe(400);
    }
  });

  it("un negocio solo exporta lo suyo", async () => {
    const a = await login();
    const b = await login();
    await prisma.expense.create({ data: { tenantId: a.id, concept: "Solo del negocio A", amount: 123456 } });
    const r = await app.inject({ method: "GET", url: "/dashboard/export?format=xlsx", headers: b.headers, remoteAddress: b.remoteAddress });
    expect(Object.values(unzip(r.rawPayload)).join("")).not.toContain("Solo del negocio A");
  });
});
