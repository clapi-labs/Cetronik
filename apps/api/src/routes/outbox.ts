import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { SessionPayload } from "../auth/session.js";
import { countOutbox, discardOutbox, listOutbox, markSent, restoreOutbox } from "../services/outbox.js";

export function registerOutboxRoutes(app: FastifyInstance, prisma: PrismaClient, requireAuth: (req: FastifyRequest) => SessionPayload) {
  const idOf = (req: FastifyRequest) => z.object({ id: z.string().min(1).max(64) }).parse(req.params).id;

  app.get("/outbox", async (req) => listOutbox(prisma, requireAuth(req).tid));
  // Burbuja de la pestaña «Por enviar».
  app.get("/outbox/count", async (req) => ({ count: await countOutbox(prisma, requireAuth(req).tid) }));

  app.post("/outbox/:id/sent", async (req, reply) => {
    const s = requireAuth(req);
    await markSent(prisma, s.tid, idOf(req), s.uid);
    return reply.code(204).send();
  });
  app.post("/outbox/:id/restore", async (req, reply) => {
    await restoreOutbox(prisma, requireAuth(req).tid, idOf(req));
    return reply.code(204).send();
  });
  app.post("/outbox/:id/discard", async (req, reply) => {
    await discardOutbox(prisma, requireAuth(req).tid, idOf(req));
    return reply.code(204).send();
  });
}
