import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { MAX_PASSWORD_LENGTH } from "../auth/password.js";
import { ROLES } from "../auth/roles.js";
import type { SessionPayload } from "../auth/session.js";
import { createUser, listUsers, resetUserPassword, updateUser } from "../services/users.js";

/**
 * Usuarios del negocio (#30). Solo el dueño llega aquí: lo decide `forbiddenReason` (auth/roles.ts) para todo /users.
 */
export function registerUserRoutes(app: FastifyInstance, prisma: PrismaClient, requireAuth: (req: FastifyRequest) => SessionPayload) {
  const idParam = (req: FastifyRequest) => z.object({ id: z.string().min(1).max(64) }).parse(req.params).id;
  const name = z.string().max(60);
  const role = z.enum(ROLES);
  const password = z.string().max(MAX_PASSWORD_LENGTH);

  app.get("/users", async (req) => {
    const s = requireAuth(req);
    return listUsers(prisma, s.tid);
  });

  app.post("/users", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const body = z.object({ username: z.string().max(64), name, role, password }).strict().parse(req.body);
    return reply.code(201).send(await createUser(prisma, s.tid, body));
  });

  app.patch("/users/:id", async (req) => {
    const s = requireAuth(req);
    const body = z
      .object({ name: name.optional(), role: role.optional(), active: z.boolean().optional() })
      .strict()
      .refine((v) => Object.keys(v).length > 0, "No hay nada que cambiar")
      .parse(req.body);
    return updateUser(prisma, s.tid, s.uid, idParam(req), body);
  });

  app.post("/users/:id/password", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const body = z.object({ password }).strict().parse(req.body);
    await resetUserPassword(prisma, s.tid, s.uid, idParam(req), body.password);
    return reply.code(204).send();
  });
}
