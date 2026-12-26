import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { SessionPayload } from "../auth/session.js";
import { systemHealth, systemUsage } from "../services/system.js";

/** Solo el desarrollador llega aquí: lo decide `forbiddenReason` (auth/roles.ts) para todo /system. */
export function registerSystemRoutes(app: FastifyInstance, prisma: PrismaClient, requireAuth: (req: FastifyRequest) => SessionPayload, opts: { manual: boolean }) {
  const rate = z.number().int().min(0).max(100_000_000).nullable();

  app.get("/system/health", async (req) => systemHealth(prisma, requireAuth(req).tid, { whatsappToken: !!process.env.WHATSAPP_ACCESS_TOKEN, manual: opts.manual }));

  app.get("/system/usage", async (req) => systemUsage(prisma, requireAuth(req).tid));

  app.put("/system/costs", async (req) => {
    const s = requireAuth(req);
    const body = z.object({ templateCost: rate, serverMonthlyCost: rate }).strict().parse(req.body);
    await prisma.tenant.update({ where: { id: s.tid }, data: body });
    return systemUsage(prisma, s.tid);
  });
}
