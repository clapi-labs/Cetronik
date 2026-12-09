import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { SessionPayload } from "../auth/session.js";
import { barcodeSvg } from "../domain/barcode.js";
import { NotFoundError } from "../errors.js";
import { parseRange } from "../http/range.js";
import { bogotaDay } from "../services/dashboard.js";
import {
  changeStock,
  countLowStock,
  createProduct,
  createSale,
  findProductByCode,
  getSale,
  getStoreReport,
  isLowStock,
  listMovements,
  listProducts,
  listSales,
  PAYMENT_METHODS,
  updateProduct,
  voidSale,
} from "../services/store.js";
import { buildStoreExport, storeFileName, storeToPdf, storeToXlsx } from "../export/storeReport.js";

/**
 * Rutas del almacén (venta de productos), todas bajo /store: separadas de las de reparaciones (/orders, /dashboard,
 * /expenses). Piden sesión igual que el resto del portal.
 */

const MAX_MONEY = 100_000_000; // COP por unidad: más es casi seguro un error de dedo
const money = z.number().int().min(0).max(MAX_MONEY);
const text = (max: number) => z.string().trim().max(max);
const idParam = (req: FastifyRequest) => z.object({ id: z.string().min(1).max(64) }).parse(req.params).id;

const productBody = z.object({
  code: text(40).nullable().optional(),
  name: text(120).min(1, "Escribe el nombre del producto"),
  category: text(60).nullable().optional(),
  description: text(500).nullable().optional(),
  price: money,
  cost: money,
  stock: z.number().int().min(0).max(1_000_000).optional(),
  minStock: z.number().int().min(0).max(1_000_000).optional(),
});

const withLow = <T extends { stock: number; minStock: number; active: boolean }>(p: T) => ({ ...p, lowStock: isLowStock(p) });

export function registerStoreRoutes(app: FastifyInstance, prisma: PrismaClient, requireAuth: (req: FastifyRequest) => SessionPayload) {
  // ---------- Productos ----------
  app.get("/store/products", async (req) => {
    const s = requireAuth(req);
    const q = z
      .object({ q: z.string().max(80).optional(), low: z.enum(["1", "0"]).optional(), all: z.enum(["1", "0"]).optional() })
      .parse(req.query);
    const rows = await listProducts(prisma, s.tid, { q: q.q, lowStock: q.low === "1", includeInactive: q.all === "1" });
    return rows.map(withLow);
  });

  // Burbuja de la pestaña Almacén: productos por reponer.
  app.get("/store/low-stock", async (req) => {
    const s = requireAuth(req);
    return { count: await countLowStock(prisma, s.tid) };
  });

  // Lo que manda el lector de códigos al vender: un producto exacto o 404.
  app.get("/store/products/by-code/:code", async (req, reply) => {
    const s = requireAuth(req);
    const { code } = z.object({ code: z.string().min(1).max(64) }).parse(req.params);
    const p = await findProductByCode(prisma, s.tid, code);
    if (!p) return reply.code(404).send({ error: `No hay ningún producto con el código ${code.trim()}` });
    return withLow(p);
  });

  app.get("/store/products/:id", async (req) => {
    const s = requireAuth(req);
    const p = await prisma.product.findFirst({ where: { id: idParam(req), tenantId: s.tid } });
    if (!p) throw new NotFoundError("Producto no encontrado");
    return withLow(p);
  });

  app.post("/store/products", async (req, reply) => {
    const s = requireAuth(req);
    const b = productBody.parse(req.body);
    return reply.code(201).send(withLow(await createProduct(prisma, s.tid, { ...b, actorId: s.uid })));
  });

  app.patch("/store/products/:id", async (req) => {
    const s = requireAuth(req);
    const b = productBody
      .omit({ stock: true })
      .extend({ code: text(40).optional(), active: z.boolean().optional() })
      .partial()
      .strict()
      .refine((v) => Object.keys(v).length > 0, "No hay nada que cambiar")
      .parse(req.body);
    return withLow(await updateProduct(prisma, s.tid, idParam(req), b));
  });

  // Entrada de mercancía o ajuste de inventario (con bitácora).
  app.post("/store/products/:id/stock", async (req) => {
    const s = requireAuth(req);
    const b = z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("PURCHASE"), quantity: z.number().int().min(1).max(1_000_000), unitCost: money.optional(), note: text(200).nullable().optional() }),
        z.object({ kind: z.literal("ADJUSTMENT"), quantity: z.number().int().min(-1_000_000).max(1_000_000), note: text(200) }),
      ])
      .parse(req.body);
    return withLow(await changeStock(prisma, s.tid, idParam(req), { ...b, actorId: s.uid }));
  });

  app.get("/store/products/:id/movements", async (req) => {
    const s = requireAuth(req);
    return listMovements(prisma, s.tid, idParam(req));
  });

  // Etiqueta con el código de barras, para imprimir y pegar en el producto o el estante.
  app.get("/store/products/:id/barcode.svg", async (req, reply) => {
    const s = requireAuth(req);
    const p = await prisma.product.findFirst({ where: { id: idParam(req), tenantId: s.tid }, select: { code: true, name: true } });
    if (!p) throw new NotFoundError("Producto no encontrado");
    const { label } = z.object({ label: z.enum(["1", "0"]).default("1") }).parse(req.query);
    const name = p.name.length > 34 ? `${p.name.slice(0, 33)}…` : p.name;
    return reply
      .header("Content-Type", "image/svg+xml; charset=utf-8")
      .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
      .header("Cache-Control", "private, no-cache")
      .send(barcodeSvg(p.code, { label: label === "1" ? name : undefined }));
  });

  // ---------- Ventas ----------
  app.get("/store/sales", async (req) => {
    const s = requireAuth(req);
    return listSales(prisma, s.tid, parseRange(req.query, bogotaDay(new Date())));
  });

  app.get("/store/sales/:id", async (req) => {
    const s = requireAuth(req);
    return getSale(prisma, s.tid, idParam(req));
  });

  app.post("/store/sales", { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const b = z
      .object({
        items: z
          .array(z.object({ productId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(10_000), unitPrice: money.optional() }).strict())
          .min(1, "La venta no tiene productos")
          .max(100, "Máximo 100 renglones por venta"),
        paymentMethod: z.enum(PAYMENT_METHODS).optional(),
        note: text(200).nullable().optional(),
      })
      .strict()
      .parse(req.body);
    return reply.code(201).send(await createSale(prisma, s.tid, { ...b, soldById: s.uid }));
  });

  app.post("/store/sales/:id/void", async (req) => {
    const s = requireAuth(req);
    const { reason } = z.object({ reason: text(200).min(1, "Escribe por qué se anula la venta") }).parse(req.body);
    return voidSale(prisma, s.tid, idParam(req), reason, s.uid);
  });

  // ---------- Reporte (cierre de mes) ----------
  app.get("/store/report", async (req) => {
    const s = requireAuth(req);
    return getStoreReport(prisma, s.tid, parseRange(req.query, bogotaDay(new Date())));
  });

  app.get("/store/report/export", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const { format } = z.object({ format: z.enum(["xlsx", "pdf"]) }).parse(req.query);
    const x = await buildStoreExport(prisma, s.tid, parseRange(req.query, bogotaDay(new Date())));
    return reply
      .header("Content-Type", format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf")
      .header("Content-Disposition", `attachment; filename="${storeFileName(x.report, format)}"`)
      .send(format === "xlsx" ? storeToXlsx(x) : storeToPdf(x));
  });
}
