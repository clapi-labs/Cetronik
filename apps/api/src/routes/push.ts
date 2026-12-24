import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { Session } from "../auth/sessions.js";
import { allowedEndpoint, deleteSubscription, getVapidKeys, notify, saveSubscription } from "../services/push.js";

/** Notificaciones de este dispositivo: cada quien activa o apaga las suyas. */
export function registerPushRoutes(app: FastifyInstance, prisma: PrismaClient, requireAuth: (req: FastifyRequest) => Session) {
  const endpoint = z.string().max(1000).refine(allowedEndpoint, "Este navegador no es compatible con las notificaciones");
  const sessionId = (req: FastifyRequest) => {
    const { sid } = requireAuth(req);
    if (!sid) throw Object.assign(new Error("Vuelve a iniciar sesión para activar las notificaciones"), { statusCode: 401 });
    return sid;
  };

  app.get("/push", async (req) => {
    requireAuth(req);
    return { publicKey: (await getVapidKeys(prisma)).publicKey };
  });

  app.post("/push", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const sid = sessionId(req);
    const body = z.object({ subscription: z.object({ endpoint, keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }) }) }).parse(req.body);
    await saveSubscription(prisma, sid, body.subscription, req.headers.origin ?? "");
    return reply.code(204).send();
  });

  app.delete("/push", async (req, reply) => {
    const sid = sessionId(req);
    const body = z.object({ endpoint: z.string().max(1000) }).strict().parse(req.body);
    await deleteSubscription(prisma, sid, body.endpoint);
    return reply.code(204).send();
  });

  app.post("/push/test", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const s = requireAuth(req);
    const sent = await notify(prisma, s.tid, { title: "Cetronik", body: "Las notificaciones funcionan en este dispositivo.", url: "/", tag: "prueba" }, { sessionId: sessionId(req), log: (m) => app.log.warn(m) });
    return { sent };
  });
}
