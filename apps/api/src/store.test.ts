import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import {
  barcodeModules,
  barcodeSvg,
  CODE128_TABLE,
  code128Symbols,
  gs1CheckDigit,
  internalEan13,
  isValidGs1,
  normalizeProductCode,
  symbologyOf,
} from "./domain/barcode.js";
import {
  changeStock,
  codeVariants,
  createProduct,
  createSale,
  findProductByCode,
  getStoreReport,
  listMovements,
  listProducts,
  listSales,
  saleLabel,
  updateProduct,
  voidSale,
} from "./services/store.js";
import { getDashboard } from "./services/dashboard.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";
import { buildStoreExport, storeToPdf, storeToXlsx } from "./export/storeReport.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const RANGE = { from: "2020-01-01", to: "2099-12-31" };
let app: FastifyInstance;
let tenants = 0;

const newTenant = async () => (await prisma.tenant.create({ data: { name: `Almacén ${suffix}-${++tenants}` } })).id;

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "s".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("códigos de barras", () => {
  it("valida el dígito de control GS1 (EAN-13, UPC-A, EAN-8)", () => {
    expect(gs1CheckDigit("400638133393")).toBe(1);
    expect(isValidGs1("4006381333931")).toBe(true);
    expect(isValidGs1("4006381333932")).toBe(false);
    expect(isValidGs1("036000291452")).toBe(true); // UPC-A
    expect(isValidGs1("96385074")).toBe(true); // EAN-8
    expect(isValidGs1("12345")).toBe(false);
    expect(isValidGs1("ABCDEFGHIJKLM")).toBe(false);
  });

  it("genera EAN-13 internos (prefijo 2, uso dentro de la tienda) con control válido", () => {
    let i = 0;
    const seq = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.0, 0.15];
    const code = internalEan13(() => seq[i++ % seq.length]!);
    expect(code).toBe(`212345678901${gs1CheckDigit("212345678901")}`);
    for (let n = 0; n < 50; n++) {
      const c = internalEan13();
      expect(c).toMatch(/^2\d{12}$/);
      expect(isValidGs1(c)).toBe(true);
    }
  });

  it("normaliza lo que teclea el lector y rechaza lo que no se puede imprimir", () => {
    expect(normalizeProductCode("  abc-123 ")).toBe("ABC-123");
    expect(normalizeProductCode("4006 3813 3393 1")).toBe("4006381333931");
    expect(normalizeProductCode("ab")).toBeNull();
    expect(normalizeProductCode("café")).toBeNull();
    expect(normalizeProductCode("-ABC")).toBeNull();
    expect(normalizeProductCode("A".repeat(33))).toBeNull();
  });

  it("elige la simbología: la comercial si el control es válido, Code 128 si no", () => {
    expect(symbologyOf("4006381333931")).toBe("EAN13");
    expect(symbologyOf("036000291452")).toBe("EAN13");
    expect(symbologyOf("96385074")).toBe("EAN8");
    expect(symbologyOf("4006381333932")).toBe("CODE128");
    expect(symbologyOf("CABLE-USB")).toBe("CODE128");
  });

  it("dibuja barras con la estructura de cada estándar", () => {
    // Cada símbolo de Code 128 mide 11 módulos; el de parada, 13.
    CODE128_TABLE.forEach((p, i) => expect([...p].reduce((a, w) => a + Number(w), 0), `símbolo ${i}`).toBe(i === 106 ? 13 : 11));
    const ean = barcodeModules("4006381333931").modules;
    expect(ean).toHaveLength(95);
    expect(ean.slice(0, 3)).toBe("101");
    expect(ean.slice(45, 50)).toBe("01010");
    expect(barcodeModules("036000291452").modules).toBe(barcodeModules("0036000291452").modules);
    expect(barcodeModules("96385074").modules).toHaveLength(67);
    // Code 128: juego C para dígitos en pares, B para lo demás; control = suma ponderada módulo 103.
    expect(code128Symbols("1234")).toEqual([105, 12, 34, (105 + 12 * 1 + 34 * 2) % 103, 106]);
    const b = code128Symbols("AB");
    expect(b.slice(0, 3)).toEqual([104, 33, 34]);
    expect(b[3]).toBe((104 + 33 + 34 * 2) % 103);
    expect(barcodeModules("123").modules.length).toBe(11 * 5 + 13); // inicio + 3 + control + parada
  });

  it("el SVG escapa el texto y lleva el código legible", () => {
    const svg = barcodeSvg("ABC-123", { label: `Cable <USB> & "C"` });
    expect(svg).toContain("&lt;USB&gt; &amp; &quot;C&quot;");
    expect(svg).toContain(">ABC-123<");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(barcodeSvg("4006381333931")).not.toContain("sans-serif");
  });

  it("variantes UPC-A / EAN-13 del mismo código", () => {
    expect(codeVariants("036000291452")).toEqual(["036000291452", "0036000291452"]);
    expect(codeVariants("0036000291452")).toEqual(["0036000291452", "036000291452"]);
    expect(codeVariants("ABC")).toEqual(["ABC"]);
  });
});

describe("productos e inventario", () => {
  it("registra con código propio o generado y deja la entrada inicial en la bitácora", async () => {
    const t = await newTenant();
    const a = await createProduct(prisma, t, { code: " 4006381333931 ", name: "  Cargador USB-C ", price: 25000, cost: 12000, stock: 10, minStock: 3, category: "Cargadores" });
    expect(a).toMatchObject({ code: "4006381333931", name: "Cargador USB-C", stock: 10, category: "Cargadores", active: true });
    const b = await createProduct(prisma, t, { name: "Pasta térmica", price: 8000, cost: 3000 });
    expect(b.code).toMatch(/^2\d{12}$/);
    expect(b.stock).toBe(0);
    const ma = await listMovements(prisma, t, a.id);
    expect(ma).toMatchObject([{ kind: "INITIAL", quantity: 10, stockAfter: 10, unitCost: 12000 }]);
    expect(await listMovements(prisma, t, b.id)).toEqual([]);
  });

  it("no repite códigos, tampoco entre la forma UPC-A y EAN-13 del mismo", async () => {
    const t = await newTenant();
    await createProduct(prisma, t, { code: "036000291452", name: "Pilas AA", price: 5000, cost: 2000 });
    await expect(createProduct(prisma, t, { code: "036000291452", name: "Otro", price: 1, cost: 1 })).rejects.toThrow("ya es de «Pilas AA»");
    await expect(createProduct(prisma, t, { code: "0036000291452", name: "Otro", price: 1, cost: 1 })).rejects.toThrow("ya es de «Pilas AA»");
    await expect(createProduct(prisma, t, { code: "a b", name: "Otro", price: 1, cost: 1 })).rejects.toThrow("El código debe tener");
    // Otro negocio sí puede usar el mismo código.
    await expect(createProduct(prisma, await newTenant(), { code: "036000291452", name: "Pilas", price: 1, cost: 1 })).resolves.toBeTruthy();
  });

  it("si el código generado ya existe, prueba con otro", async () => {
    const t = await newTenant();
    const zeros = () => 0; // siempre genera 2000000000008
    const first = await createProduct(prisma, t, { name: "Uno", price: 1, cost: 1 }, zeros);
    expect(first.code).toBe("2000000000008");
    let calls = 0;
    const second = await createProduct(prisma, t, { name: "Dos", price: 1, cost: 1 }, () => (calls++ < 11 ? 0 : 0.5));
    expect(second.code).not.toBe(first.code);
  });

  it("edita datos, cambia el código y se puede desactivar; el stock no se edita a mano", async () => {
    const t = await newTenant();
    const p = await createProduct(prisma, t, { name: "Control remoto", price: 30000, cost: 15000, stock: 2 });
    const other = await createProduct(prisma, t, { code: "CTRL-LG", name: "Control LG", price: 1, cost: 1 });
    const u = await updateProduct(prisma, t, p.id, { name: "Control universal", price: 32000, category: "  ", description: "Para TV", minStock: 1, code: "ctrl-univ" });
    expect(u).toMatchObject({ name: "Control universal", price: 32000, category: null, description: "Para TV", minStock: 1, code: "CTRL-UNIV", stock: 2 });
    await expect(updateProduct(prisma, t, p.id, { code: "CTRL-LG" })).rejects.toThrow("ya es de «Control LG»");
    await expect(updateProduct(prisma, t, other.id, { code: "CTRL-LG" })).resolves.toMatchObject({ code: "CTRL-LG" });
    await expect(updateProduct(prisma, await newTenant(), p.id, { name: "x" })).rejects.toThrow("Producto no encontrado");
    expect((await updateProduct(prisma, t, p.id, { active: false, cost: 14000 })).active).toBe(false);
    expect(await listProducts(prisma, t)).toHaveLength(1);
    expect(await listProducts(prisma, t, { includeInactive: true })).toHaveLength(2);
  });

  it("busca por nombre, categoría, código exacto o el comienzo del código, y filtra stock bajo", async () => {
    const t = await newTenant();
    await createProduct(prisma, t, { code: "FUS-10A", name: "Fusible 10 A", category: "Repuestos", price: 2000, cost: 500, stock: 1, minStock: 5 });
    await createProduct(prisma, t, { code: "036000291452", name: "Pilas AA", category: "Pilas", price: 5000, cost: 2000, stock: 20, minStock: 5 });
    await createProduct(prisma, t, { name: "Agotado", price: 1, cost: 1, stock: 0 });
    const names = async (q: Parameters<typeof listProducts>[2]) => (await listProducts(prisma, t, q)).map((p) => p.name);
    expect(await names({ q: "fusible" })).toEqual(["Fusible 10 A"]);
    expect(await names({ q: "pilas" })).toEqual(["Pilas AA"]);
    expect(await names({ q: "fus-" })).toEqual(["Fusible 10 A"]);
    expect(await names({ q: "0036000291452" })).toEqual(["Pilas AA"]);
    expect(await names({ q: "ñ ñ" })).toEqual([]);
    expect(await names({ lowStock: true })).toEqual(["Agotado", "Fusible 10 A"]);
    expect((await findProductByCode(prisma, t, "0036000291452"))?.name).toBe("Pilas AA");
    expect(await findProductByCode(prisma, t, "??")).toBeNull();
  });

  it("entradas: suman stock y el costo queda en el promedio ponderado", async () => {
    const t = await newTenant();
    const p = await createProduct(prisma, t, { name: "Cable HDMI", price: 20000, cost: 1000, stock: 10 });
    const a = await changeStock(prisma, t, p.id, { kind: "PURCHASE", quantity: 10, unitCost: 2000, note: "Factura 55" });
    expect(a).toMatchObject({ stock: 20, cost: 1500 });
    const b = await changeStock(prisma, t, p.id, { kind: "PURCHASE", quantity: 5 }); // sin costo: el actual
    expect(b).toMatchObject({ stock: 25, cost: 1500 });
    const empty = await createProduct(prisma, t, { name: "Nuevo", price: 1, cost: 999 });
    expect(await changeStock(prisma, t, empty.id, { kind: "PURCHASE", quantity: 3, unitCost: 700 })).toMatchObject({ stock: 3, cost: 700 });
    const log = await listMovements(prisma, t, p.id);
    expect(log.map((m) => [m.kind, m.quantity, m.stockAfter, m.unitCost])).toEqual([
      ["PURCHASE", 5, 25, 1500],
      ["PURCHASE", 10, 20, 2000],
      ["INITIAL", 10, 10, 1000],
    ]);
    expect(log[1]!.note).toBe("Factura 55");
  });

  it("ajustes: con signo y motivo, sin dejar stock negativo", async () => {
    const t = await newTenant();
    const p = await createProduct(prisma, t, { name: "Tornillos", price: 100, cost: 20, stock: 4 });
    expect((await changeStock(prisma, t, p.id, { kind: "ADJUSTMENT", quantity: -3, note: "Conteo" })).stock).toBe(1);
    await expect(changeStock(prisma, t, p.id, { kind: "ADJUSTMENT", quantity: -2, note: "Daño" })).rejects.toThrow("No se pueden quitar 2: de «Tornillos» hay 1");
    await expect(changeStock(prisma, t, p.id, { kind: "ADJUSTMENT", quantity: 0, note: "x" })).rejects.toThrow("no cambia nada");
    await expect(changeStock(prisma, t, p.id, { kind: "ADJUSTMENT", quantity: 1, note: "  " })).rejects.toThrow("motivo");
    await expect(changeStock(prisma, t, p.id, { kind: "PURCHASE", quantity: 0 })).rejects.toThrow("al menos una unidad");
    await expect(changeStock(prisma, await newTenant(), p.id, { kind: "PURCHASE", quantity: 1 })).rejects.toThrow("Producto no encontrado");
    await expect(listMovements(prisma, await newTenant(), p.id)).rejects.toThrow("Producto no encontrado");
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(1);
  });
});

describe("ventas", () => {
  it("descuenta el inventario, numera en orden y congela precio y costo", async () => {
    const t = await newTenant();
    const a = await createProduct(prisma, t, { name: "Audífonos", price: 40000, cost: 18000, stock: 5 });
    const b = await createProduct(prisma, t, { name: "Forro", price: 15000, cost: 5000, stock: 3 });
    const s1 = await createSale(prisma, t, { items: [{ productId: a.id, quantity: 2 }, { productId: b.id, quantity: 1, unitPrice: 12000 }], paymentMethod: "TRANSFER", note: " cliente frecuente " });
    expect(s1).toMatchObject({ number: 1, total: 92000, totalCost: 41000, paymentMethod: "TRANSFER", note: "cliente frecuente" });
    expect(s1.items.map((i) => [i.name, i.quantity, i.unitPrice, i.unitCost])).toEqual([
      ["Audífonos", 2, 40000, 18000],
      ["Forro", 1, 12000, 5000],
    ]);
    const s2 = await createSale(prisma, t, { items: [{ productId: a.id, quantity: 1 }] });
    expect(s2).toMatchObject({ number: 2, paymentMethod: "CASH" });
    expect(saleLabel(s2.number)).toBe("V-0002");
    expect((await prisma.product.findUniqueOrThrow({ where: { id: a.id } })).stock).toBe(2);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: b.id } })).stock).toBe(2);
    // Cambiar el precio después no toca lo vendido.
    await updateProduct(prisma, t, a.id, { price: 1, cost: 1, name: "Renombrado" });
    expect((await listSales(prisma, t, RANGE)).find((s) => s.number === 1)!.items[0]).toMatchObject({ name: "Audífonos", unitPrice: 40000, unitCost: 18000 });
    const log = await listMovements(prisma, t, a.id);
    expect(log[0]).toMatchObject({ kind: "SALE", quantity: -1, stockAfter: 2, sale: { number: 2 } });
  });

  it("sin stock suficiente no se vende nada (ni los otros renglones)", async () => {
    const t = await newTenant();
    const a = await createProduct(prisma, t, { name: "Mouse", price: 30000, cost: 10000, stock: 5 });
    const b = await createProduct(prisma, t, { name: "Teclado", price: 50000, cost: 20000, stock: 1 });
    await expect(createSale(prisma, t, { items: [{ productId: a.id, quantity: 2 }, { productId: b.id, quantity: 2 }] })).rejects.toThrow("No hay suficiente «Teclado»: pediste 2 y queda 1");
    // El mismo producto en dos renglones suma para revisar el stock.
    await expect(createSale(prisma, t, { items: [{ productId: a.id, quantity: 3 }, { productId: a.id, quantity: 3, unitPrice: 1 }] })).rejects.toThrow("pediste 6 y quedan 5");
    expect((await prisma.product.findUniqueOrThrow({ where: { id: a.id } })).stock).toBe(5);
    expect(await prisma.productSale.count({ where: { tenantId: t } })).toBe(0);
    expect(await prisma.stockMovement.count({ where: { tenantId: t, kind: "SALE" } })).toBe(0);
  });

  it("rechaza productos desactivados, ajenos, ventas vacías y totales absurdos", async () => {
    const t = await newTenant();
    const off = await createProduct(prisma, t, { name: "Viejo", price: 1, cost: 1, stock: 1 });
    await updateProduct(prisma, t, off.id, { active: false });
    await expect(createSale(prisma, t, { items: [{ productId: off.id, quantity: 1 }] })).rejects.toThrow("está desactivado");
    const foreign = await createProduct(prisma, await newTenant(), { name: "Ajeno", price: 1, cost: 1, stock: 1 });
    await expect(createSale(prisma, t, { items: [{ productId: foreign.id, quantity: 1 }] })).rejects.toThrow("ya no existe");
    await expect(createSale(prisma, t, { items: [] })).rejects.toThrow("no tiene productos");
    const big = await createProduct(prisma, t, { name: "Caro", price: 100_000_000, cost: 1, stock: 100 });
    await expect(createSale(prisma, t, { items: [{ productId: big.id, quantity: 11 }] })).rejects.toThrow("demasiado alto");
    expect((await prisma.product.findUniqueOrThrow({ where: { id: foreign.id } })).stock).toBe(1);
  });

  it("dos ventas simultáneas del último artículo: solo una lo consigue y los números no se repiten", async () => {
    const t = await newTenant();
    const last = await createProduct(prisma, t, { name: "Último", price: 10000, cost: 5000, stock: 1 });
    const many = await createProduct(prisma, t, { name: "Muchos", price: 1000, cost: 500, stock: 100 });
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => createSale(prisma, t, { items: [{ productId: last.id, quantity: 1 }] })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: last.id } })).stock).toBe(0);
    const burst = await Promise.all(Array.from({ length: 8 }, () => createSale(prisma, t, { items: [{ productId: many.id, quantity: 2 }] })));
    expect(new Set(burst.map((s) => s.number)).size).toBe(8);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: many.id } })).stock).toBe(84);
  });

  it("anular devuelve el stock una sola vez y saca la venta del reporte", async () => {
    const t = await newTenant();
    const p = await createProduct(prisma, t, { name: "Memoria USB", price: 25000, cost: 10000, stock: 4 });
    const sale = await createSale(prisma, t, { items: [{ productId: p.id, quantity: 1 }, { productId: p.id, quantity: 2, unitPrice: 20000 }] });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(1);
    await expect(voidSale(prisma, t, sale.id, " ")).rejects.toThrow("por qué");
    const v = await voidSale(prisma, t, sale.id, "Se cobró dos veces");
    expect(v.voidedAt).not.toBeNull();
    expect(v.voidReason).toBe("Se cobró dos veces");
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(4);
    await expect(voidSale(prisma, t, sale.id, "otra vez")).rejects.toThrow("ya estaba anulada");
    await expect(voidSale(prisma, await newTenant(), sale.id, "x")).rejects.toThrow("Venta no encontrada");
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(4);
    const log = await listMovements(prisma, t, p.id);
    expect(log[0]).toMatchObject({ kind: "VOID", quantity: 3, stockAfter: 4, note: "Se cobró dos veces" });
    const r = await getStoreReport(prisma, t, RANGE);
    expect(r.sales).toMatchObject({ count: 0, revenue: 0, profit: 0, margin: null });
    expect(r.voided).toEqual({ count: 1, total: 65000 });
  });
});

describe("cierre del mes (reporte)", () => {
  it("suma ventas, costo de lo vendido y ganancia; por producto, por medio de pago y por día", async () => {
    const t = await newTenant();
    const a = await createProduct(prisma, t, { name: "Bombillo LED", price: 10000, cost: 4000, stock: 50, minStock: 10 });
    const b = await createProduct(prisma, t, { name: "Extensión", price: 30000, cost: 21000, stock: 5, minStock: 5 });
    await createSale(prisma, t, { items: [{ productId: a.id, quantity: 3 }], paymentMethod: "CASH" });
    await createSale(prisma, t, { items: [{ productId: a.id, quantity: 1 }, { productId: b.id, quantity: 2 }], paymentMethod: "CARD" });
    const voided = await createSale(prisma, t, { items: [{ productId: b.id, quantity: 1 }] });
    await voidSale(prisma, t, voided.id, "error");

    const r = await getStoreReport(prisma, t, RANGE);
    expect(r.sales).toEqual({ count: 2, units: 6, revenue: 100000, cost: 58000, profit: 42000, margin: 42 });
    expect(r.byProduct).toEqual([
      { productId: b.id, code: b.code, name: "Extensión", units: 2, revenue: 60000, cost: 42000, profit: 18000 },
      { productId: a.id, code: a.code, name: "Bombillo LED", units: 4, revenue: 40000, cost: 16000, profit: 24000 },
    ]);
    expect(r.byPaymentMethod).toEqual([
      { method: "CASH", count: 1, total: 30000 },
      { method: "CARD", count: 1, total: 70000 },
    ]);
    expect(r.voided).toEqual({ count: 1, total: 30000 });
    // Inventario de hoy: 46 bombillos y 3 extensiones (la anulada volvió).
    expect(r.inventory).toEqual({ products: 2, units: 49, valueAtCost: 46 * 4000 + 3 * 21000, valueAtPrice: 46 * 10000 + 3 * 30000, lowStock: 1 });
    expect(r.daily.reduce((s, d) => s + d.revenue, 0)).toBe(100000);
    expect(r.daily.reduce((s, d) => s + d.profit, 0)).toBe(42000);

    const month = await getStoreReport(prisma, t, { from: "2026-02-01", to: "2026-02-28" });
    expect(month.daily).toHaveLength(28);
    expect(month.daily[0]).toEqual({ day: "2026-02-01", revenue: 0, profit: 0 });
  });

  it("es una contabilidad aparte: vender productos no mueve la de reparaciones, ni al revés", async () => {
    const t = await newTenant();
    const before = await getDashboard(prisma, t, RANGE);
    const p = await createProduct(prisma, t, { name: "Cargador", price: 50000, cost: 20000, stock: 3 });
    await createSale(prisma, t, { items: [{ productId: p.id, quantity: 2 }] });
    const after = await getDashboard(prisma, t, RANGE);
    expect(after.income).toEqual(before.income);
    expect(after.expenses).toEqual(before.expenses);
    expect(after.profit).toBe(before.profit);

    const o = await createOrder(prisma, { tenantId: t, customer: { fullName: "Luis Perez", phone: "3001112233" }, device: { type: "TV", fault: "No prende" } });
    await sendQuote(prisma, o.id, { laborCost: 80000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    await prisma.expense.create({ data: { tenantId: t, concept: "Repuesto", amount: 10000 } });
    const store = await getStoreReport(prisma, t, RANGE);
    expect(store.sales).toMatchObject({ revenue: 100000, cost: 40000, profit: 60000 });
    expect((await getDashboard(prisma, t, RANGE)).income.total).toBe(80000);
  });

  it("Excel y PDF del cierre con las mismas cifras", async () => {
    const t = await newTenant();
    const p = await createProduct(prisma, t, { name: "Cable <HDMI> & 4K", price: 20000, cost: 8000, stock: 10 });
    await createSale(prisma, t, { items: [{ productId: p.id, quantity: 3 }], paymentMethod: "TRANSFER" });
    const v = await createSale(prisma, t, { items: [{ productId: p.id, quantity: 1 }] });
    await voidSale(prisma, t, v.id, "x");
    const x = await buildStoreExport(prisma, t, RANGE);
    expect(x.sales.map((s) => [s.number, s.total, s.voided])).toEqual([
      ["V-0001", 60000, false],
      ["V-0002", 20000, true],
    ]);
    const xlsx = storeToXlsx(x).toString("latin1");
    expect(xlsx).toContain("Cable &lt;HDMI&gt; &amp; 4K");
    expect(xlsx).toContain("<v>60000</v>");
    expect(xlsx).toContain("<v>36000</v>"); // ganancia
    expect(xlsx).toContain('name="Por producto"');
    const pdf = storeToPdf(x).toString("latin1");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("($60.000)");
    expect(pdf).toContain("($36.000)");
    expect(pdf).toContain("(60 %)");
  });
});

describe("rutas HTTP del almacén", () => {
  let n = 0;
  async function login() {
    const tenantId = await newTenant();
    const username = `alm_${suffix}_${++n}`;
    await prisma.user.create({ data: { tenantId, username, passwordHash: await hashPassword("clave-segura-123") } });
    const remoteAddress = `10.77.${n}.1`;
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: "clave-segura-123" }, remoteAddress });
    const cookie = `${r.cookies[0]!.name}=${r.cookies[0]!.value}`;
    const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) => app.inject({ method, url, payload: payload as object, headers: { cookie }, remoteAddress });
    return { tenantId, call };
  }

  it("todo pide sesión", async () => {
    for (const url of ["/store/products", "/store/low-stock", "/store/sales", "/store/report", "/store/report/export?format=pdf", "/store/products/x/barcode.svg"]) {
      expect((await app.inject({ method: "GET", url })).statusCode, url).toBe(401);
    }
    expect((await app.inject({ method: "POST", url: "/store/sales", payload: { items: [] } })).statusCode).toBe(401);
  });

  it("flujo completo: registrar, escanear, vender, anular y cerrar el mes", async () => {
    const { call } = await login();
    const created = await call("POST", "/store/products", { code: "036000291452", name: "Pilas AA x4", price: 12000, cost: 6000, stock: 10, minStock: 2 });
    expect(created.statusCode).toBe(201);
    const product = created.json();
    expect(product).toMatchObject({ code: "036000291452", lowStock: false });

    const scanned = await call("GET", "/store/products/by-code/0036000291452");
    expect(scanned.json().id).toBe(product.id);
    expect((await call("GET", "/store/products/by-code/NOEXISTE")).statusCode).toBe(404);
    expect((await call("GET", `/store/products/${product.id}`)).json().name).toBe("Pilas AA x4");
    expect((await call("GET", "/store/products?q=pilas")).json()).toHaveLength(1);

    const sale = await call("POST", "/store/sales", { items: [{ productId: product.id, quantity: 9 }], paymentMethod: "CARD" });
    expect(sale.statusCode).toBe(201);
    expect(sale.json()).toMatchObject({ number: 1, total: 108000, totalCost: 54000 });
    expect((await call("GET", "/store/products?low=1")).json().map((p: { id: string }) => p.id)).toEqual([product.id]);
    expect((await call("GET", "/store/low-stock")).json()).toEqual({ count: 1 });
    const tooMany = await call("POST", "/store/sales", { items: [{ productId: product.id, quantity: 2 }] });
    expect(tooMany.statusCode).toBe(400);
    expect(tooMany.json().error).toContain("queda 1");

    expect((await call("GET", `/store/sales/${sale.json().id}`)).json().items).toHaveLength(1);
    expect((await call("GET", "/store/sales")).json()).toHaveLength(1);
    expect((await call("POST", `/store/products/${product.id}/stock`, { kind: "PURCHASE", quantity: 5, unitCost: 7000 })).json()).toMatchObject({ stock: 6 });
    expect((await call("POST", `/store/products/${product.id}/stock`, { kind: "ADJUSTMENT", quantity: -1, note: "Dañado" })).json()).toMatchObject({ stock: 5 });
    expect((await call("GET", `/store/products/${product.id}/movements`)).json()).toHaveLength(4);
    expect((await call("PATCH", `/store/products/${product.id}`, { price: 13000, active: true })).json()).toMatchObject({ price: 13000 });

    const report = (await call("GET", "/store/report")).json();
    expect(report.sales).toMatchObject({ revenue: 108000, cost: 54000, profit: 54000 });
    const voided = await call("POST", `/store/sales/${sale.json().id}/void`, { reason: "Devolución" });
    expect(voided.json().voidedAt).toBeTruthy();
    expect((await call("GET", "/store/report")).json().sales.revenue).toBe(0);

    const svg = await call("GET", `/store/products/${product.id}/barcode.svg`);
    expect(svg.headers["content-type"]).toContain("image/svg+xml");
    expect(svg.headers["content-security-policy"]).toContain("sandbox");
    expect(svg.body).toContain("Pilas AA x4");
    expect((await call("GET", `/store/products/${product.id}/barcode.svg?label=0`)).body).not.toContain("Pilas AA x4");

    const x = await call("GET", "/store/report/export?format=xlsx&from=2026-01-01&to=2026-12-31");
    expect(x.headers["content-disposition"]).toBe('attachment; filename="cetronik-almacen-2026-01-01_2026-12-31.xlsx"');
    expect(x.rawPayload.subarray(0, 2).toString()).toBe("PK");
    const p = await call("GET", "/store/report/export?format=pdf");
    expect(p.headers["content-type"]).toBe("application/pdf");
  });

  it("un negocio no ve ni toca los productos ni las ventas de otro", async () => {
    const a = await login();
    const b = await login();
    const prod = (await a.call("POST", "/store/products", { name: "Privado", price: 1000, cost: 500, stock: 3 })).json();
    const sale = (await a.call("POST", "/store/sales", { items: [{ productId: prod.id, quantity: 1 }] })).json();
    expect((await b.call("GET", `/store/products/${prod.id}`)).statusCode).toBe(404);
    expect((await b.call("PATCH", `/store/products/${prod.id}`, { name: "x" })).statusCode).toBe(404);
    expect((await b.call("POST", `/store/products/${prod.id}/stock`, { kind: "PURCHASE", quantity: 1 })).statusCode).toBe(404);
    expect((await b.call("GET", `/store/products/${prod.id}/movements`)).statusCode).toBe(404);
    expect((await b.call("GET", `/store/products/${prod.id}/barcode.svg`)).statusCode).toBe(404);
    expect((await b.call("GET", `/store/products/by-code/${prod.code}`)).statusCode).toBe(404);
    expect((await b.call("POST", "/store/sales", { items: [{ productId: prod.id, quantity: 1 }] })).statusCode).toBe(404);
    expect((await b.call("GET", `/store/sales/${sale.id}`)).statusCode).toBe(404);
    expect((await b.call("POST", `/store/sales/${sale.id}/void`, { reason: "x" })).statusCode).toBe(404);
    expect((await b.call("GET", "/store/products")).json()).toEqual([]);
    expect((await b.call("GET", "/store/report")).json().sales.revenue).toBe(0);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: prod.id } })).stock).toBe(2);
  });

  it("valida lo que llega", async () => {
    const { call } = await login();
    const prod = (await call("POST", "/store/products", { name: "Válido", price: 1000, cost: 500 })).json();
    const bad: [string, string, unknown][] = [
      ["POST", "/store/products", { name: "", price: 1, cost: 1 }],
      ["POST", "/store/products", { name: "x", price: -1, cost: 1 }],
      ["POST", "/store/products", { name: "x", price: 1.5, cost: 1 }],
      ["POST", "/store/products", { name: "x", price: 1, cost: 1, stock: -2 }],
      ["POST", "/store/products", { name: "x", price: 1, cost: 1, code: "café" }],
      ["PATCH", `/store/products/${prod.id}`, {}],
      ["PATCH", `/store/products/${prod.id}`, { stock: 99 }],
      ["POST", `/store/products/${prod.id}/stock`, { kind: "PURCHASE", quantity: 0 }],
      ["POST", `/store/products/${prod.id}/stock`, { kind: "ADJUSTMENT", quantity: 1 }],
      ["POST", `/store/products/${prod.id}/stock`, { kind: "ROBO", quantity: 1 }],
      ["POST", "/store/sales", { items: [] }],
      ["POST", "/store/sales", { items: [{ productId: prod.id, quantity: 0 }] }],
      ["POST", "/store/sales", { items: [{ productId: prod.id, quantity: 1 }], paymentMethod: "BITCOIN" }],
      ["POST", "/store/sales", { items: [{ productId: prod.id, quantity: 1, discount: 5 }] }],
      ["POST", "/store/sales/xyz/void", { reason: "" }],
      ["GET", "/store/report?from=2026-02-30", undefined],
      ["GET", "/store/report?from=2026-05-01&to=2026-04-01", undefined],
      ["GET", "/store/report/export?format=csv", undefined],
      ["GET", "/store/products?low=si", undefined],
    ];
    for (const [method, url, payload] of bad) {
      const r = await call(method as "GET", url, payload);
      expect(r.statusCode, `${method} ${url} ${JSON.stringify(payload)}`).toBe(400);
    }
    expect((await call("GET", "/store/sales/no-existe")).statusCode).toBe(404);
    expect((await call("GET", "/store/products/no-existe")).statusCode).toBe(404);
  });
});
