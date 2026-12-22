import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { SessionPayload } from "../auth/session.js";
import { adjustPrices, createPriceItem, deletePriceItem, listPriceItems, updatePriceItem } from "../services/priceList.js";

/**
 * Lista de precios (/price-list). Todos la ven, porque se usa al registrar equipos; cambiarla es solo del dueño
 * (lo decide auth/roles.ts por la ruta).
 */

const MAX_PRICE = 100_000_000;
const name = (max: number, msg: string) => z.string().trim().min(1, msg).max(max);
const fields = {
  device: name(60, "Escribe el equipo"),
  service: name(120, "Escribe el arreglo"),
  price: z.number().int().min(0).max(MAX_PRICE),
  depositPct: z.number().int().min(1, "El abono va de 1 a 100 %").max(100, "El abono va de 1 a 100 %").nullable(),
};
const createBody = z.object({ ...fields, depositPct: fields.depositPct.optional() });
const patchBody = z.object(fields).partial().refine((b) => Object.keys(b).length > 0, "No hay nada que cambiar");
const adjustBody = z.object({
  percent: z.number().int().min(-90, "Máximo bajar 90 %").max(300, "Máximo subir 300 %").refine((p) => p !== 0, "Escribe cuánto subir o bajar"),
  device: z.string().trim().min(1).max(60).optional(),
});
const idParam = (req: FastifyRequest) => z.object({ id: z.string().min(1).max(64) }).parse(req.params).id;

const view = (i: { id: string; device: string; service: string; price: number; depositPct: number | null; updatedAt: Date }) => ({
  id: i.id,
  device: i.device,
  service: i.service,
  price: i.price,
  depositPct: i.depositPct,
  updatedAt: i.updatedAt,
});

export function registerPriceListRoutes(app: FastifyInstance, prisma: PrismaClient, requireAuth: (req: FastifyRequest) => SessionPayload) {
  app.get("/price-list", async (req) => {
    const s = requireAuth(req);
    return (await listPriceItems(prisma, s.tid)).map(view);
  });

  app.post("/price-list", async (req, reply) => {
    const s = requireAuth(req);
    const item = await createPriceItem(prisma, s.tid, createBody.parse(req.body));
    return reply.code(201).send(view(item));
  });

  app.patch("/price-list/:id", async (req) => {
    const s = requireAuth(req);
    return view(await updatePriceItem(prisma, s.tid, idParam(req), patchBody.parse(req.body)));
  });

  app.delete("/price-list/:id", async (req, reply) => {
    const s = requireAuth(req);
    await deletePriceItem(prisma, s.tid, idParam(req));
    return reply.code(204).send();
  });

  app.post("/price-list/adjust", async (req) => {
    const s = requireAuth(req);
    const b = adjustBody.parse(req.body);
    return (await adjustPrices(prisma, s.tid, b.percent, b.device)).map(view);
  });
}
