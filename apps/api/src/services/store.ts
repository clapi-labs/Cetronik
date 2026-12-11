import { Prisma, type PrismaClient, type SalePaymentMethod } from "@prisma/client";
import { internalEan13, normalizeProductCode } from "../domain/barcode.js";
import { DomainError, NotFoundError } from "../errors.js";
import { bogotaDay, startOfBogotaDay, type DashboardRange } from "./dashboard.js";

/**
 * Almacén: productos, inventario y venta de productos.
 *
 * Es una línea de negocio aparte de las reparaciones: nada de aquí toca órdenes, pagos ni gastos, y nada de allá
 * entra en estas cifras. La ganancia de una venta se calcula con el costo congelado al vender (ver ProductSaleItem).
 */

const DAY_MS = 86_400_000;
export const PAYMENT_METHODS = ["CASH", "TRANSFER", "CARD", "OTHER"] as const satisfies readonly SalePaymentMethod[];
export const PAYMENT_LABEL: Record<SalePaymentMethod, string> = { CASH: "Efectivo", TRANSFER: "Transferencia", CARD: "Tarjeta", OTHER: "Otro" };
/** Tope de una venta: evita importes que no caben en la base y errores de dedo (un cero de más). */
const MAX_SALE_TOTAL = 1_000_000_000;

export interface ProductInput {
  code?: string | null;
  name: string;
  category?: string | null;
  description?: string | null;
  price: number;
  cost: number;
  stock?: number;
  minStock?: number;
  /** Quién lo registra (queda en el movimiento inicial). */
  actorId?: string;
}

/** Nombre de quien hizo algo, para el historial. */
const WHO = { select: { name: true, username: true } } as const;

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Código válido o error en español: lo que se guarde debe poder escanearse e imprimirse. */
function requireCode(raw: string): string {
  const code = normalizeProductCode(raw);
  if (!code) throw new DomainError("El código debe tener de 3 a 32 letras, números o los signos . _ / - (sin espacios)");
  return code;
}

/**
 * Formas en que puede llegar el mismo código desde un lector: un UPC-A (12 dígitos) a veces se lee como EAN-13 con
 * un 0 delante, y al revés. Se busca por todas para que el producto aparezca lo configure como lo configure.
 */
export function codeVariants(code: string): string[] {
  if (/^\d{12}$/.test(code)) return [code, `0${code}`];
  if (/^0\d{12}$/.test(code)) return [code, code.slice(1)];
  return [code];
}

export async function createProduct(prisma: PrismaClient, tenantId: string, input: ProductInput, random: () => number = Math.random) {
  const given = input.code?.trim() ? requireCode(input.code) : null;
  const stock = input.stock ?? 0;
  // Sin código: se genera un EAN-13 interno. Si por azar ya existe, se intenta con otro.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = given ?? internalEan13(random);
    try {
      return await prisma.$transaction(async (tx) => {
        const clash = await tx.product.findFirst({ where: { tenantId, code: { in: codeVariants(code) } }, select: { name: true } });
        if (clash) throw new CodeTaken(code, clash.name);
        const product = await tx.product.create({
          data: {
            tenantId,
            code,
            name: input.name.trim(),
            category: input.category?.trim() || null,
            description: input.description?.trim() || null,
            price: input.price,
            cost: input.cost,
            stock,
            minStock: input.minStock ?? 0,
          },
        });
        if (stock > 0) {
          await tx.stockMovement.create({ data: { tenantId, productId: product.id, kind: "INITIAL", quantity: stock, stockAfter: stock, unitCost: input.cost, actorId: input.actorId } });
        }
        return product;
      });
    } catch (e) {
      const taken = e instanceof CodeTaken || isUniqueViolation(e);
      if (!taken) throw e;
      if (given) throw new DomainError(e instanceof CodeTaken ? `El código ${code} ya es de «${e.productName}»` : `El código ${code} ya está en uso`);
    }
  }
  throw new DomainError("No se pudo generar un código libre; inténtalo de nuevo");
}

class CodeTaken extends Error {
  constructor(
    public code: string,
    public productName: string,
  ) {
    super(code);
  }
}

export interface ProductPatch {
  code?: string;
  name?: string;
  category?: string | null;
  description?: string | null;
  price?: number;
  cost?: number;
  minStock?: number;
  active?: boolean;
}

/** Edita los datos del producto. El stock no se edita aquí: cambia solo con entradas, ajustes y ventas (queda la bitácora). */
export async function updateProduct(prisma: PrismaClient, tenantId: string, id: string, patch: ProductPatch) {
  const found = await prisma.product.findFirst({ where: { id, tenantId }, select: { id: true } });
  if (!found) throw new NotFoundError("Producto no encontrado");
  const code = patch.code !== undefined ? requireCode(patch.code) : undefined;
  if (code) {
    const clash = await prisma.product.findFirst({ where: { tenantId, code: { in: codeVariants(code) }, id: { not: id } }, select: { name: true } });
    if (clash) throw new DomainError(`El código ${code} ya es de «${clash.name}»`);
  }
  try {
    return await prisma.product.update({
      where: { id },
      data: {
        ...(code !== undefined && { code }),
        ...(patch.name !== undefined && { name: patch.name.trim() }),
        ...(patch.category !== undefined && { category: patch.category?.trim() || null }),
        ...(patch.description !== undefined && { description: patch.description?.trim() || null }),
        ...(patch.price !== undefined && { price: patch.price }),
        ...(patch.cost !== undefined && { cost: patch.cost }),
        ...(patch.minStock !== undefined && { minStock: patch.minStock }),
        ...(patch.active !== undefined && { active: patch.active }),
      },
    });
  } catch (e) {
    // Carrera: otro producto tomó el código entre la revisión y el guardado.
    if (isUniqueViolation(e)) throw new DomainError(`El código ${code} ya está en uso`);
    throw e;
  }
}

/** Un producto con su código buscado como lo lea el lector (ver codeVariants). */
export async function findProductByCode(prisma: PrismaClient, tenantId: string, raw: string) {
  const code = normalizeProductCode(raw);
  if (!code) return null;
  return prisma.product.findFirst({ where: { tenantId, code: { in: codeVariants(code) } } });
}

export interface ProductListQuery {
  q?: string;
  /** Solo los que están en el mínimo o por debajo (incluye agotados). */
  lowStock?: boolean;
  includeInactive?: boolean;
}

export async function listProducts(prisma: PrismaClient, tenantId: string, query: ProductListQuery = {}) {
  const term = query.q?.trim();
  const where: Prisma.ProductWhereInput = { tenantId, ...(query.includeInactive ? {} : { active: true }) };
  if (term) {
    const code = normalizeProductCode(term);
    where.OR = [
      ...(code ? [{ code: { in: codeVariants(code) } }, { code: { startsWith: code } }] : []),
      { name: { contains: term, mode: "insensitive" } },
      { category: { contains: term, mode: "insensitive" } },
    ];
  }
  const rows = await prisma.product.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], take: 500 });
  // «Stock bajo» compara dos columnas de la misma fila: se filtra aquí (los productos de un local son pocos).
  return query.lowStock ? rows.filter(isLowStock) : rows;
}

/** Cuántos productos activos están en su mínimo o por debajo (incluye agotados): burbuja de la pestaña Almacén. */
export async function countLowStock(prisma: PrismaClient, tenantId: string): Promise<number> {
  const [r] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM "Product" WHERE "tenantId" = ${tenantId} AND "active" AND "stock" <= "minStock"`;
  return Number(r!.n);
}

export const isLowStock = (p: { stock: number; minStock: number; active: boolean }) => p.active && p.stock <= p.minStock;

export interface StockChange {
  kind: "PURCHASE" | "ADJUSTMENT";
  /** Entrada: unidades que llegan (> 0). Ajuste: diferencia con signo (+ sobran, − faltan). */
  quantity: number;
  /** Solo en entradas: costo de cada unidad que llega. Si falta, se toma el costo actual. */
  unitCost?: number;
  note?: string | null;
  actorId?: string;
}

/**
 * Entrada de mercancía o ajuste de inventario. En una entrada el costo del producto pasa a ser el promedio ponderado
 * entre lo que había y lo que llega, que es el que se usa para la ganancia de las próximas ventas.
 */
export async function changeStock(prisma: PrismaClient, tenantId: string, productId: string, change: StockChange) {
  if (change.kind === "PURCHASE" && change.quantity <= 0) throw new DomainError("Una entrada debe sumar al menos una unidad");
  if (change.kind === "ADJUSTMENT" && change.quantity === 0) throw new DomainError("El ajuste no cambia nada");
  if (change.kind === "ADJUSTMENT" && !change.note?.trim()) throw new DomainError("Escribe el motivo del ajuste (conteo, daño, pérdida…)");
  return prisma.$transaction(async (tx) => {
    // La fila queda bloqueada hasta el final: dos entradas o ajustes simultáneos no se pisan el promedio ni el stock.
    const [p] = await tx.$queryRaw<{ stock: number; cost: number; name: string }[]>`
      SELECT "stock", "cost", "name" FROM "Product" WHERE "id" = ${productId} AND "tenantId" = ${tenantId} FOR UPDATE`;
    if (!p) throw new NotFoundError("Producto no encontrado");
    const stockAfter = p.stock + change.quantity;
    if (stockAfter < 0) throw new DomainError(`No se pueden quitar ${-change.quantity}: de «${p.name}» hay ${p.stock}`);
    let cost = p.cost;
    let unitCost: number | null = null;
    if (change.kind === "PURCHASE") {
      unitCost = change.unitCost ?? p.cost;
      cost = p.stock > 0 ? Math.round((p.stock * p.cost + change.quantity * unitCost) / stockAfter) : unitCost;
    }
    const product = await tx.product.update({ where: { id: productId }, data: { stock: stockAfter, cost } });
    await tx.stockMovement.create({ data: { tenantId, productId, kind: change.kind, quantity: change.quantity, stockAfter, unitCost, note: change.note?.trim() || null, actorId: change.actorId } });
    return product;
  });
}

export async function listMovements(prisma: PrismaClient, tenantId: string, productId: string) {
  const found = await prisma.product.findFirst({ where: { id: productId, tenantId }, select: { id: true } });
  if (!found) throw new NotFoundError("Producto no encontrado");
  return prisma.stockMovement.findMany({
    where: { productId },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: 200,
    select: { id: true, kind: true, quantity: true, stockAfter: true, unitCost: true, note: true, at: true, sale: { select: { number: true } }, actor: WHO },
  });
}

// ---------- Ventas ----------

export interface SaleInput {
  items: { productId: string; quantity: number; /** Precio cobrado por unidad; si falta, el precio del producto. */ unitPrice?: number }[];
  paymentMethod?: SalePaymentMethod;
  note?: string | null;
  /** Quién vendió. */
  soldById?: string;
}

/** Número visible de la venta: V-0001. */
export const saleLabel = (n: number) => `V-${String(n).padStart(4, "0")}`;

/**
 * Registra una venta y descuenta el inventario, todo o nada. Si de algún producto no alcanza el stock, no se vende
 * nada y el error dice cuánto queda. Dos ventas simultáneas del último artículo: solo una lo consigue.
 */
export async function createSale(prisma: PrismaClient, tenantId: string, input: SaleInput) {
  if (input.items.length === 0) throw new DomainError("La venta no tiene productos");
  // Lo pedido por producto (un mismo producto puede venir en dos renglones si se cobró a dos precios).
  const need = new Map<string, number>();
  for (const it of input.items) need.set(it.productId, (need.get(it.productId) ?? 0) + it.quantity);

  return prisma.$transaction(async (tx) => {
    // Un consecutivo por negocio sin huecos ni repetidos: las ventas del mismo negocio se numeran de a una.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`store-sale:${tenantId}`}))`;
    const products = await tx.product.findMany({ where: { tenantId, id: { in: [...need.keys()] } } });
    const byId = new Map(products.map((p) => [p.id, p]));
    for (const id of need.keys()) {
      const p = byId.get(id);
      if (!p) throw new NotFoundError("Uno de los productos ya no existe");
      if (!p.active) throw new DomainError(`«${p.name}» está desactivado y no se puede vender`);
    }

    const lines = input.items.map((it) => {
      const p = byId.get(it.productId)!;
      return { productId: p.id, code: p.code, name: p.name, quantity: it.quantity, unitPrice: it.unitPrice ?? p.price, unitCost: p.cost };
    });
    const total = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    const totalCost = lines.reduce((s, l) => s + l.quantity * l.unitCost, 0);
    if (total > MAX_SALE_TOTAL) throw new DomainError("El total de la venta es demasiado alto; revisa cantidades y precios");

    const last = await tx.productSale.aggregate({ where: { tenantId }, _max: { number: true } });
    const sale = await tx.productSale.create({
      data: {
        tenantId,
        number: (last._max.number ?? 0) + 1,
        paymentMethod: input.paymentMethod ?? "CASH",
        total,
        totalCost,
        note: input.note?.trim() || null,
        soldById: input.soldById,
        items: { create: lines },
      },
      include: { items: true },
    });

    // Descuento condicionado (stock >= lo pedido): si otra venta se llevó las unidades, aquí no se descuenta y se aborta todo.
    // En orden de id, para que dos ventas con los mismos productos no se bloqueen entre sí.
    for (const [productId, qty] of [...need.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const { count } = await tx.product.updateMany({ where: { id: productId, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
      if (count === 0) {
        const now = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { name: true, stock: true } });
        throw new DomainError(`No hay suficiente «${now.name}»: pediste ${qty} y ${now.stock === 1 ? "queda 1" : `quedan ${now.stock}`}`);
      }
      const { stock } = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { stock: true } });
      await tx.stockMovement.create({ data: { tenantId, productId, kind: "SALE", quantity: -qty, stockAfter: stock, saleId: sale.id, actorId: input.soldById } });
    }
    return sale;
  });
}

/** Anula una venta: el stock vuelve, la venta sale de los reportes y queda registrada con su motivo. */
export async function voidSale(prisma: PrismaClient, tenantId: string, saleId: string, reason: string, actorId?: string) {
  if (!reason.trim()) throw new DomainError("Escribe por qué se anula la venta");
  return prisma.$transaction(async (tx) => {
    // Marcar primero (solo si no estaba anulada) evita devolver el stock dos veces con dos clics seguidos.
    const { count } = await tx.productSale.updateMany({ where: { id: saleId, tenantId, voidedAt: null }, data: { voidedAt: new Date(), voidReason: reason.trim(), voidedById: actorId } });
    if (count === 0) {
      const exists = await tx.productSale.findFirst({ where: { id: saleId, tenantId }, select: { id: true } });
      throw exists ? new DomainError("La venta ya estaba anulada") : new NotFoundError("Venta no encontrada");
    }
    const items = await tx.productSaleItem.findMany({ where: { saleId }, select: { productId: true, quantity: true } });
    const back = new Map<string, number>();
    for (const it of items) back.set(it.productId, (back.get(it.productId) ?? 0) + it.quantity);
    for (const [productId, qty] of [...back.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const p = await tx.product.update({ where: { id: productId }, data: { stock: { increment: qty } }, select: { stock: true } });
      await tx.stockMovement.create({ data: { tenantId, productId, kind: "VOID", quantity: qty, stockAfter: p.stock, saleId, note: reason.trim(), actorId } });
    }
    return tx.productSale.findUniqueOrThrow({ where: { id: saleId }, include: { items: true } });
  });
}

const rangeBounds = (range: DashboardRange) => ({ gte: startOfBogotaDay(range.from), lt: new Date(startOfBogotaDay(range.to).getTime() + DAY_MS) });

/** Tope de la lista del portal; el archivo para el contador las pide todas (`limit: null`). */
export const SALES_LIMIT = 1000;

export async function listSales(prisma: PrismaClient, tenantId: string, range: DashboardRange, limit: number | null = SALES_LIMIT) {
  return prisma.productSale.findMany({
    where: { tenantId, soldAt: rangeBounds(range) },
    orderBy: [{ soldAt: "desc" }, { number: "desc" }],
    ...(limit === null ? {} : { take: limit }),
    include: { items: { orderBy: { id: "asc" } }, soldBy: WHO, voidedBy: WHO },
  });
}

export async function getSale(prisma: PrismaClient, tenantId: string, id: string) {
  const sale = await prisma.productSale.findFirst({ where: { id, tenantId }, include: { items: { orderBy: { id: "asc" } }, soldBy: WHO, voidedBy: WHO } });
  if (!sale) throw new NotFoundError("Venta no encontrada");
  return sale;
}

// ---------- Reporte (cierre de mes) ----------

export interface StoreReport {
  range: DashboardRange;
  /** Ventas no anuladas del periodo. */
  sales: { count: number; units: number; revenue: number; cost: number; profit: number; /** Ganancia / ventas, en %, con un decimal. */ margin: number | null };
  voided: { count: number; total: number };
  byProduct: { productId: string; code: string; name: string; units: number; revenue: number; cost: number; profit: number }[];
  byPaymentMethod: { method: SalePaymentMethod; count: number; total: number }[];
  daily: { day: string; revenue: number; profit: number }[];
  /** Foto del inventario de hoy (no del periodo): lo que hay en bodega, valorado a costo y a precio de venta. */
  inventory: { products: number; units: number; valueAtCost: number; valueAtPrice: number; lowStock: number };
}

export async function getStoreReport(prisma: PrismaClient, tenantId: string, range: DashboardRange): Promise<StoreReport> {
  const bounds = rangeBounds(range);
  const [sales, byProduct, inv] = await Promise.all([
    prisma.productSale.findMany({ where: { tenantId, soldAt: bounds }, select: { soldAt: true, total: true, totalCost: true, paymentMethod: true, voidedAt: true } }),
    prisma.$queryRaw<{ productId: string; code: string; name: string; units: bigint; revenue: bigint; cost: bigint }[]>`
      SELECT i."productId", p."code", p."name",
             SUM(i."quantity") AS units,
             SUM(i."quantity"::bigint * i."unitPrice") AS revenue,
             SUM(i."quantity"::bigint * i."unitCost") AS cost
        FROM "ProductSaleItem" i
        JOIN "ProductSale" s ON s."id" = i."saleId"
        JOIN "Product" p ON p."id" = i."productId"
       WHERE s."tenantId" = ${tenantId} AND s."voidedAt" IS NULL AND s."soldAt" >= ${bounds.gte} AND s."soldAt" < ${bounds.lt}
       GROUP BY i."productId", p."code", p."name"
       ORDER BY revenue DESC, p."name" ASC`,
    prisma.$queryRaw<{ products: bigint; units: bigint | null; cost: bigint | null; price: bigint | null; low: bigint }[]>`
      SELECT COUNT(*) AS products, SUM("stock") AS units,
             SUM("stock"::bigint * "cost") AS cost, SUM("stock"::bigint * "price") AS price,
             COUNT(*) FILTER (WHERE "stock" <= "minStock") AS low
        FROM "Product" WHERE "tenantId" = ${tenantId} AND "active"`,
  ]);

  const live = sales.filter((s) => !s.voidedAt);
  const revenue = live.reduce((a, s) => a + s.total, 0);
  const cost = live.reduce((a, s) => a + s.totalCost, 0);
  const profit = revenue - cost;
  const voided = sales.filter((s) => s.voidedAt);

  const methods = new Map<SalePaymentMethod, { count: number; total: number }>();
  const days = new Map<string, { revenue: number; profit: number }>();
  for (const s of live) {
    const m = methods.get(s.paymentMethod) ?? { count: 0, total: 0 };
    methods.set(s.paymentMethod, { count: m.count + 1, total: m.total + s.total });
    const key = bogotaDay(s.soldAt);
    const d = days.get(key) ?? { revenue: 0, profit: 0 };
    days.set(key, { revenue: d.revenue + s.total, profit: d.profit + s.total - s.totalCost });
  }
  // Todos los días del rango, también los que no tuvieron ventas (la gráfica no se salta días).
  const daily: StoreReport["daily"] = [];
  for (let t = startOfBogotaDay(range.from).getTime(); t < bounds.lt.getTime(); t += DAY_MS) {
    const key = bogotaDay(new Date(t));
    daily.push({ day: key, ...(days.get(key) ?? { revenue: 0, profit: 0 }) });
  }

  const products = byProduct.map((r) => {
    const rev = Number(r.revenue);
    const c = Number(r.cost);
    return { productId: r.productId, code: r.code, name: r.name, units: Number(r.units), revenue: rev, cost: c, profit: rev - c };
  });
  const i = inv[0]!;
  return {
    range,
    sales: {
      count: live.length,
      units: products.reduce((a, p) => a + p.units, 0),
      revenue,
      cost,
      profit,
      margin: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : null,
    },
    voided: { count: voided.length, total: voided.reduce((a, s) => a + s.total, 0) },
    byProduct: products,
    byPaymentMethod: PAYMENT_METHODS.filter((m) => methods.has(m)).map((m) => ({ method: m, ...methods.get(m)! })),
    daily,
    inventory: { products: Number(i.products), units: Number(i.units ?? 0), valueAtCost: Number(i.cost ?? 0), valueAtPrice: Number(i.price ?? 0), lowStock: Number(i.low) },
  };
}
