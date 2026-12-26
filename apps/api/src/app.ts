import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import type { PrismaClient, Prisma } from "@prisma/client";
import { completeReminder, countNeedsReminders, dismissReminder, listOrderReminders, listReminders, resolveReminder, snoozeReminder } from "./services/reminders.js";
import { addPhoto, deletePhoto, getPhoto, getPhotoThumb, listPhotos } from "./services/photos.js";
import { z } from "zod";
import type { Config } from "./config.js";
import { hashPassword, MAX_PASSWORD_LENGTH, passwordProblem, verifyPassword } from "./auth/password.js";
import { LoginThrottle } from "./auth/loginThrottle.js";
import { createSession, readSession, SESSION_COOKIE, SESSION_TTL_SECONDS } from "./auth/session.js";
import { extendSession, listSessions, liveSessionUser, openSession, revokeOtherSessions, revokeSession, type Session } from "./auth/sessions.js";
import { forbiddenReason } from "./auth/roles.js";
import { normalizeCode } from "./domain/orderCode.js";
import { ORDER_STATUSES, type OrderStatus } from "./domain/orderStatus.js";
import { isPressing, urgencyOf, URGENCY_RANK, type Urgency } from "./domain/urgency.js";
import { addCost, listCosts, removeCost, totalCost, updateCost } from "./services/costs.js";
import { changeStatus, createOrder, namesByPhone, markPaidInAdvance, setDeposit, setNeededBy, updateOrder } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";
import { bogotaDay, getDashboard, startOfBogotaDay } from "./services/dashboard.js";
import { DomainError, NotFoundError } from "./errors.js";
import { buildReport, reportFileName } from "./export/report.js";
import { reportToXlsx } from "./export/xlsx.js";
import { reportToPdf } from "./export/pdf.js";
import { dbIsUp } from "./services/watchdog.js";
import { day, parseRange } from "./http/range.js";
import { registerPriceListRoutes } from "./routes/priceList.js";
import { registerStoreRoutes } from "./routes/store.js";
import { registerUserRoutes } from "./routes/users.js";
import { registerSystemRoutes } from "./routes/system.js";
import { registerPushRoutes } from "./routes/push.js";
import { registerOutboxRoutes } from "./routes/outbox.js";
import { listOutbox } from "./services/outbox.js";
import { newOrderPush, notify } from "./services/push.js";
import { getThread, listConversations, reactToMessage, sendAgentMessage, sendShopLocation, updateConversation } from "./services/conversations.js";
import { getMessageFile, sendAgentFile } from "./services/messageMedia.js";

// Los errores de validación que ve Daniel salen en español.
z.config(z.locales.es());

declare module "fastify" {
  interface FastifyRequest {
    session: Session | null;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
/** El historial del equipo, con quién hizo cada cosa desde el portal. */
const EVENTS = { orderBy: { at: "asc" }, include: { actor: { select: { name: true, username: true } } } } satisfies Prisma.Order$eventsArgs;
// Hash falso para que un usuario inexistente tarde lo mismo que uno real (evita enumerar usuarios).
const DUMMY_HASH = await hashPassword("no-existe");

/** Respuesta a un usuario bloqueado por intentos fallidos. */
function tooManyAttempts(reply: FastifyReply, wait: number) {
  const minutes = Math.ceil(wait / 60_000);
  reply.header("Retry-After", Math.ceil(wait / 1000));
  return reply.code(429).send({ error: `Demasiados intentos. Intenta de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.` });
}

export async function buildApp(
  prisma: PrismaClient,
  config: Pick<Config, "SESSION_SECRET" | "NODE_ENV"> & Partial<Pick<Config, "TRUST_PROXY" | "WHATSAPP_MODE">>,
): Promise<FastifyInstance> {
  const trustProxy = config.TRUST_PROXY?.split(",").map((ip) => ip.trim()).filter(Boolean);
  const app = Fastify({
    logger:
      config.NODE_ENV === "test"
        ? false
        : {
            // Los logs nunca llevan la consulta de la URL (búsquedas por nombre o celular) ni encabezados (cookie de sesión).
            serializers: { req: (req) => ({ method: req.method, url: req.url?.split("?")[0], remoteAddress: req.ip }) },
          },
    trustProxy: trustProxy?.length ? trustProxy : false,
  });
  const throttle = new LoginThrottle(prisma);
  const whatsappMode = config.WHATSAPP_MODE ?? "manual";
  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  app.decorateRequest("session", null);
  app.addHook("onRequest", async (req) => {
    const s = readSession(req.cookies[SESSION_COOKIE], config.SESSION_SECRET);
    if (!s) return;
    // La firma no basta: el usuario debe existir, estar activo, seguir en ese negocio y no haber cerrado esta sesión ni todas.
    const user = await liveSessionUser(prisma, s);
    req.session = user ? { ...s, ...user } : null;
  });
  // Permisos por rol (#30): se deciden aquí, por el patrón de la ruta, antes de cada endpoint.
  app.addHook("onRequest", async (req, reply) => {
    if (!req.session) return;
    const reason = forbiddenReason(req.session.role, req.routeOptions.url);
    if (reason) return reply.code(403).send({ error: reason });
  });
  // CSRF (R15): una petición que cambia datos debe venir del propio portal. Los navegadores envían
  // Sec-Fetch-Site; si dice que viene de otro sitio, se rechaza aunque traiga la cookie. Los webhooks no pasan
  // por aquí con cookie y se autentican con su firma, así que se excluyen.
  app.addHook("onRequest", async (req, reply) => {
    if (SAFE_METHODS.has(req.method) || req.url.startsWith("/webhooks/")) return;
    const site = req.headers["sec-fetch-site"];
    if (typeof site === "string" && site !== "same-origin" && site !== "none") {
      req.log.warn({ site, url: req.url.split("?")[0] }, "petición de otro sitio rechazada");
      return reply.code(403).send({ error: "Origen no permitido" });
    }
  });
  // El carácter nulo (\u0000) no se puede guardar en Postgres y haría fallar la consulta con un 500: se rechaza de entrada,
  // venga en la ruta, en la consulta o en el cuerpo.
  const hasNul = (v: unknown) => v !== undefined && v !== null && (typeof v === "string" ? v.includes("\u0000") : JSON.stringify(v).includes("\\u0000"));
  app.addHook("preValidation", async (req, reply) => {
    if (req.url.startsWith("/webhooks/")) return; // ahí se limpia (webhooks/routes.ts): rechazar haría que el proveedor reintente sin fin
    if (/%00/i.test(req.url) || hasNul(req.query) || hasNul(req.body)) {
      return reply.code(400).send({ error: "El texto contiene caracteres no permitidos" });
    }
  });
  app.addHook("onSend", (_req, reply, _payload, done) => {
    if (!reply.hasHeader("Cache-Control")) reply.header("Cache-Control", "no-store");
    reply.header("X-Content-Type-Options", "nosniff");
    done();
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    if (err instanceof NotFoundError) return reply.code(404).send({ error: err.message });
    if (err instanceof DomainError) return reply.code(400).send({ error: err.message });
    if (err instanceof z.ZodError) return reply.code(400).send({ error: err.issues.map((i) => i.message).join("; ") });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: "Error interno" });
  });

  const requireAuth = (req: FastifyRequest): Session => {
    if (!req.session) throw Object.assign(new Error("Sesión no válida"), { statusCode: 401 });
    return req.session;
  };

  // Chequeo de salud: 200 solo si la base responde; si no, 503 para que el monitor (o el balanceador) lo vea.
  app.get("/health", async (_req, reply) => {
    if (await dbIsUp(prisma)) return { ok: true };
    return reply.code(503).send({ ok: false });
  });

  // ---------- Autenticación ----------
  const setSessionCookie = (reply: FastifyReply, user: { id: string; tenantId: string; sessionVersion: number }, sid: string) => {
    const token = createSession({ uid: user.id, tid: user.tenantId, sv: user.sessionVersion, sid }, config.SESSION_SECRET);
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
  };

  app.post(
    "/auth/login",
    { config: { rateLimit: { max: 8, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const body = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(MAX_PASSWORD_LENGTH) }).parse(req.body);
      const username = body.username.trim().toLowerCase();
      const wait = await throttle.retryAfter(username);
      if (wait > 0) return tooManyAttempts(reply, wait);
      const user = await prisma.user.findUnique({ where: { username } });
      const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) {
        await throttle.fail(username);
        req.log.warn({ username, ip: req.ip }, "login fallido");
        return reply.code(401).send({ error: "Usuario o contraseña incorrectos" });
      }
      await throttle.succeed(username);
      // La contraseña era correcta: se puede decir que el usuario está desactivado sin ayudar a adivinar usuarios.
      if (!user.active) return reply.code(403).send({ error: "Tu usuario está desactivado. Habla con el dueño del negocio." });
      const session = await openSession(prisma, user.id, req.headers["user-agent"]);
      setSessionCookie(reply, user, session.id);
      return { username: user.username, name: user.name ?? user.username, role: user.role };
    },
  );

  // Cierra la sesión de este dispositivo: también en la base, así una copia de la cookie ya no sirve.
  app.post("/auth/logout", async (req, reply) => {
    if (req.session?.sid) await revokeSession(prisma, req.session.uid, req.session.sid);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  // Cierra la sesión en todos los dispositivos (p. ej. celular perdido): invalida todos los tokens emitidos.
  app.post("/auth/logout-all", async (req, reply) => {
    const s = requireAuth(req);
    await prisma.user.update({ where: { id: s.uid }, data: { sessionVersion: { increment: 1 } } });
    await revokeOtherSessions(prisma, s.uid);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  // Cambio de contraseña: exige la actual, cierra las demás sesiones y deja abierta solo la de este dispositivo.
  app.post(
    "/auth/password",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const s = requireAuth(req);
      const body = z
        .object({ current: z.string().min(1).max(MAX_PASSWORD_LENGTH), next: z.string().max(MAX_PASSWORD_LENGTH) })
        .parse(req.body);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: s.uid } });
      // El mismo bloqueo que al entrar: una sesión abierta no sirve para seguir probando la contraseña.
      const wait = await throttle.retryAfter(user.username);
      if (wait > 0) return tooManyAttempts(reply, wait);
      if (!(await verifyPassword(body.current, user.passwordHash))) {
        await throttle.fail(user.username);
        return reply.code(400).send({ error: "La contraseña actual no es correcta" });
      }
      const problem = passwordProblem(body.next, user.username);
      if (problem) throw new DomainError(problem);
      if (await verifyPassword(body.next, user.passwordHash)) throw new DomainError("La nueva contraseña debe ser distinta de la actual");
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(body.next), sessionVersion: { increment: 1 } },
      });
      await revokeOtherSessions(prisma, user.id, s.sid);
      const sid = s.sid ?? (await openSession(prisma, user.id, req.headers["user-agent"])).id;
      setSessionCookie(reply, updated, sid);
      return { ok: true };
    },
  );

  app.get("/auth/me", async (req, reply) => {
    const s = requireAuth(req);
    const [user, tenant] = await Promise.all([
      prisma.user.findUnique({ where: { id: s.uid }, select: { username: true } }),
      prisma.tenant.findUnique({ where: { id: s.tid }, select: { name: true } }),
    ]);
    if (!user || !tenant) throw Object.assign(new Error("Sesión no válida"), { statusCode: 401 });
    // Sesión deslizante: quien usa el portal no vuelve a iniciar sesión, y una sesión sin uso vence a los 14 días.
    // Se renueva como máximo una vez al día, cuando el portal pregunta quién es.
    // Un token de antes de las sesiones por dispositivo se cambia aquí por uno con sesión (aparece en la lista).
    const who = { id: s.uid, tenantId: s.tid, sessionVersion: s.sv };
    if (!s.sid) setSessionCookie(reply, who, (await openSession(prisma, s.uid, req.headers["user-agent"])).id);
    else if (s.exp - SESSION_TTL_SECONDS < Math.floor(Date.now() / 1000) - 24 * 3600) {
      await extendSession(prisma, s.sid);
      setSessionCookie(reply, who, s.sid);
    }
    return { username: user.username, name: s.name, role: s.role, business: tenant.name, whatsapp: whatsappMode };
  });

  // Dispositivos con la sesión abierta (Cuenta), para reconocerlos y cerrar los que no sean propios.
  app.get("/auth/sessions", async (req) => {
    const s = requireAuth(req);
    return listSessions(prisma, s.uid, s.sid);
  });

  app.delete("/auth/sessions/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
    if (!(await revokeSession(prisma, s.uid, id))) return reply.code(404).send({ error: "Esa sesión no existe o ya estaba cerrada" });
    if (id === s.sid) reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(204).send();
  });

  // ---------- Órdenes ----------
  /** Fecha límite como "AAAA-MM-DD" y su urgencia calculada con el día de hoy en Colombia. */
  const urgencyFields = (o: { neededBy: Date | null; status: string }) => {
    const neededBy = o.neededBy ? o.neededBy.toISOString().slice(0, 10) : null;
    return { neededBy, urgency: urgencyOf(neededBy, o.status as OrderStatus, bogotaDay(new Date())) };
  };

  // ¿De quién es este celular? Va por POST para que el número no quede en la dirección ni en los registros del servidor.
  app.post("/customers/lookup", async (req) => {
    const s = requireAuth(req);
    const { phone } = z.object({ phone: z.string().trim().max(30) }).strict().parse(req.body);
    return { names: await namesByPhone(prisma, s.tid, phone) };
  });

  // Registrar un equipo (todo el flujo del equipo se maneja desde el portal).
  app.post("/orders", async (req, reply) => {
    const s = requireAuth(req);
    const text = (max: number) => z.string().trim().max(max);
    const b = z
      .object({
        customerName: text(120).refine((v) => v.length > 0 && !/\d/.test(v), "Escribe el nombre del cliente, sin números"),
        customerPhone: text(20),
        deviceType: text(60).min(2, "Falta qué equipo es"),
        brand: text(60).optional(),
        model: text(60).optional(),
        fault: text(500).min(2, "Falta la falla que reporta el cliente"),
        accessories: text(200).optional(),
        deliveredByName: text(100).optional(),
        deliveredByPhone: text(20).optional(),
        depositAmount: z.number().int().positive().max(100_000_000).optional(),
        depositPaid: z.boolean().optional(),
        /** Precio que se le da al cliente. `priceAccepted`: true = ya aceptó (pasa a reparación); false/omitido = queda cotizado esperando su respuesta. */
        price: z.number().int().positive().max(100_000_000).optional(),
        priceAccepted: z.boolean().optional(),
        neededBy: day.nullable().optional(),
        /** Se van a subir fotos enseguida: el aviso al cliente las espera un momento para llevarlas. */
        photosComing: z.boolean().optional(),
        /** Opcional: si viene true se guarda que el cliente autorizó el tratamiento de datos (el portal ya no lo pregunta). */
        consent: z.boolean().optional(),
      })
      .strict()
      .parse(req.body);
    if (b.depositPaid !== undefined && b.depositAmount === undefined) throw new DomainError("Indica el monto del abono");
    if (b.priceAccepted !== undefined && b.price === undefined) throw new DomainError("Indica el precio");
    const order = await createOrder(prisma, {
      tenantId: s.tid,
      customer: { fullName: b.customerName, phone: b.customerPhone },
      device: { type: b.deviceType, brand: b.brand, model: b.model, fault: b.fault, accessories: b.accessories },
      deliveredBy: b.deliveredByName ? { name: b.deliveredByName, phone: b.deliveredByPhone } : undefined,
      deposit: b.depositAmount ? { amount: b.depositAmount, paid: b.depositPaid ?? false } : undefined,
      price: b.price ? { total: b.price, accepted: b.priceAccepted ?? false } : undefined,
      neededBy: b.neededBy ?? null,
      photosComing: b.photosComing,
      ...(b.consent === true ? { consent: { channel: "VERBAL_LOCAL" as const } } : {}),
      actorId: s.uid,
    });
    // A los demás dispositivos; sin esperar: un aviso lento no frena el registro.
    void notify(prisma, s.tid, newOrderPush({ id: order.id, code: order.code, deviceType: b.deviceType }, s.name), { exceptSessionId: s.sid, log: (m) => app.log.warn(m) });
    return reply.code(201).send({ id: order.id, code: order.code });
  });

  // ---------- Flujo del equipo desde el portal ----------
  /** El equipo debe ser del negocio de quien llama: de otro negocio responde 404, igual que si no existiera. */
  const ownOrder = async (req: FastifyRequest) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const order = await prisma.order.findFirst({ where: { id, tenantId: s.tid }, select: { id: true } });
    if (!order) throw new NotFoundError("Orden no encontrada");
    return { s, id };
  };
  const stageResult = async (id: string) => {
    const o = await prisma.order.findFirstOrThrow({ where: { id }, select: { id: true, code: true, status: true } });
    return o;
  };

  // Cotizar (o cotizar de nuevo): un solo valor, sin desglosar. Pasa a «cotización enviada» y le avisa al cliente.
  // (Por dentro se guarda todo como mano de obra y repuestos en cero; al cliente solo le llega el total.)
  app.post("/orders/:id/quote", async (req) => {
    const { s, id } = await ownOrder(req);
    const b = z.object({ total: z.number().int().positive().max(100_000_000), notes: z.string().trim().max(300).optional() }).strict().parse(req.body);
    await sendQuote(prisma, id, { laborCost: b.total, partsCost: 0, notes: b.notes || undefined, actorId: s.uid });
    return stageResult(id);
  });

  // La reparación ya estaba pagada: se salta la cotización y pasa directo a reparación (sin avisarle al cliente).
  app.post("/orders/:id/prepaid", async (req) => {
    const { s, id } = await ownOrder(req);
    const b = z.object({ amount: z.number().int().positive().max(100_000_000) }).strict().parse(req.body);
    await markPaidInAdvance(prisma, id, { amount: b.amount, actorId: s.uid });
    return stageResult(id);
  });

  // Lo que respondió el cliente a la cotización (por teléfono o en el local): aprobar pasa a reparación; rechazar, a devolver.
  app.post("/orders/:id/quote/answer", async (req) => {
    const { s, id } = await ownOrder(req);
    const b = z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("APPROVE"), payNow: z.boolean().optional(), paid: z.boolean().optional() }).strict(),
        z.object({ kind: z.literal("REJECT"), reason: z.string().trim().max(300).optional() }).strict(),
      ])
      .parse(req.body);
    await answerQuote(prisma, id, b.kind === "APPROVE" ? { kind: "APPROVE", payNow: b.payNow, paid: b.paid } : { kind: "REJECT", reason: b.reason || undefined }, undefined, s.uid);
    return stageResult(id);
  });

  // Pasar de etapa: listo para retirar, entregado o devuelto sin reparar (con el motivo).
  app.post("/orders/:id/status", async (req) => {
    const { s, id } = await ownOrder(req);
    const b = z
      .object({ to: z.enum(["READY", "DELIVERED", "RETURN_READY"]), reason: z.string().trim().max(300).optional() })
      .strict()
      .parse(req.body);
    if (b.to === "RETURN_READY" && (b.reason?.length ?? 0) < 2) throw new DomainError("Escribe el motivo de la devolución (por ejemplo: el repuesto no se consigue)");
    const note = { READY: "Marcado como listo desde el portal", DELIVERED: "Entregado, registrado desde el portal", RETURN_READY: "Devolución sin reparar, registrada desde el portal" }[b.to];
    await changeStatus(prisma, id, b.to, { note, actorId: s.uid, ...(b.to === "RETURN_READY" ? { returnReason: b.reason } : {}) });
    return stageResult(id);
  });

  // Abono: registrarlo, cambiar el monto o marcarlo recibido o pendiente.
  app.patch("/orders/:id/deposit", async (req) => {
    const { s, id } = await ownOrder(req);
    const b = z
      .object({ amount: z.number().int().positive().max(100_000_000).optional(), paid: z.boolean().optional() })
      .strict()
      .refine((v) => v.amount !== undefined || v.paid !== undefined, "No hay nada que cambiar")
      .parse(req.body);
    await setDeposit(prisma, id, b, s.uid);
    return stageResult(id);
  });

  // Costos del equipo (repuestos y lo que se gastó en él): internos, para saber la ganancia real. Se pueden agregar en cualquier etapa.
  const costBody = z.object({ concept: z.string().trim().min(1).max(120), amount: z.number().int().positive().max(100_000_000) }).strict();
  app.post("/orders/:id/costs", async (req, reply) => {
    const { s, id } = await ownOrder(req);
    const b = costBody.parse(req.body);
    return reply.code(201).send(await addCost(prisma, s.tid, id, { ...b, actorId: s.uid }));
  });
  app.patch("/orders/:id/costs/:costId", async (req) => {
    const { s, id } = await ownOrder(req);
    const { costId } = z.object({ costId: z.string().min(1) }).parse(req.params);
    const b = costBody.partial().refine((v) => Object.keys(v).length > 0, "No hay nada que cambiar").parse(req.body);
    return updateCost(prisma, s.tid, id, costId, { ...b, actorId: s.uid });
  });
  app.delete("/orders/:id/costs/:costId", async (req) => {
    const { s, id } = await ownOrder(req);
    const { costId } = z.object({ costId: z.string().min(1) }).parse(req.params);
    await removeCost(prisma, s.tid, id, costId, s.uid);
    return { ok: true };
  });

  // Cuántos equipos urgentes hay (vencidos, para hoy o para dentro de uno o dos días): burbuja de la pestaña Equipos.
  app.get("/orders/urgent", async (req) => {
    const s = requireAuth(req);
    const rows = await prisma.order.findMany({
      where: { tenantId: s.tid, neededBy: { not: null }, status: { in: ["RECEIVED", "QUOTE_SENT", "IN_REPAIR"] } },
      select: { neededBy: true, status: true },
    });
    const levels = rows.map(urgencyFields).map((r) => r.urgency);
    return { count: levels.filter(isPressing).length, today: levels.filter((u) => u === "TODAY" || u === "OVERDUE").length };
  });

  app.patch("/orders/:id/needed-by", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { neededBy } = z.object({ neededBy: day.nullable() }).parse(req.body);
    const order = await prisma.order.findFirst({ where: { id, tenantId: s.tid }, select: { id: true } });
    if (!order) return reply.code(404).send({ error: "Orden no encontrada" });
    return urgencyFields(await setNeededBy(prisma, id, neededBy, s.uid));
  });
  app.patch("/orders/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const text = (max: number) => z.string().max(max);
    const b = z
      .object({
        deviceType: text(60).optional(),
        brand: text(60).nullable().optional(),
        model: text(60).nullable().optional(),
        fault: text(500).optional(),
        accessories: text(200).nullable().optional(),
        customerName: text(100).optional(),
        customerPhone: text(20).optional(),
        deliveredByName: text(100).nullable().optional(),
        deliveredByPhone: text(20).nullable().optional(),
      })
      .strict()
      .refine((v) => Object.keys(v).length > 0, "No hay nada que cambiar")
      .parse(req.body);
    const order = await prisma.order.findFirst({ where: { id, tenantId: s.tid }, select: { id: true } });
    if (!order) return reply.code(404).send({ error: "Orden no encontrada" });
    await updateOrder(prisma, id, b, s.uid);
    const full = await prisma.order.findFirstOrThrow({
      where: { id },
      include: { customer: true, quotes: { orderBy: { version: "asc" } }, events: EVENTS, payments: { orderBy: { paidAt: "asc" } } },
    });
    return { ...full, ...urgencyFields(full) };
  });

  /** Tope de seguridad de la lista de equipos abiertos (son pocos por naturaleza; se traen todos hasta aquí). */
  const MAX_OPEN_ORDERS = 2000;
  app.get("/orders", async (req, reply) => {
    const s = requireAuth(req);
    const q = z
      .object({
        status: z.enum(ORDER_STATUSES).optional(),
        q: z.string().max(80).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
        offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
      })
      .parse(req.query);
    // Lo que está en el local (sin filtro ni búsqueda) se trae completo: un urgente antiguo nunca debe quedar fuera.
    // Entregados, reciclados y las búsquedas van de a 100 con «Ver más» (offset) y el total en la cabecera X-Total-Count.
    const openView = !q.status && !q.q?.trim();
    const take = q.limit ?? (openView ? MAX_OPEN_ORDERS : 100);

    const where: Prisma.OrderWhereInput = { tenantId: s.tid };
    if (q.status) where.status = q.status;
    else where.status = { notIn: ["DELIVERED", "RECYCLED"] }; // por defecto, lo que está en el local
    if (q.q?.trim()) {
      const term = q.q.trim();
      const code = normalizeCode(term);
      where.OR = [
        ...(code ? [{ code }] : []),
        { customer: { fullName: { contains: term, mode: "insensitive" as const } } },
        // Por celular solo si lo escrito parece un número (3+ dígitos, sin letras): así "A-02" no trae equipos por terminar en "02".
        ...(/^[\d\s+().-]+$/.test(term) && term.replace(/\D/g, "").length >= 3 ? [{ customer: { phone: { contains: term.replace(/\D/g, "") } } }] : []),
        { deviceType: { contains: term, mode: "insensitive" as const } },
        { brand: { contains: term, mode: "insensitive" as const } },
      ];
      if (!q.status) delete where.status; // al buscar se incluyen también los cerrados
    }
    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
        take,
        skip: q.offset,
        include: {
          customer: { select: { fullName: true, phone: true } },
          // Solo el id de la primera foto (miniatura) y cuántas hay: nunca los bytes.
          attachments: { select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 },
          _count: { select: { attachments: true } },
          quotes: { select: { total: true, status: true }, orderBy: { version: "desc" }, take: 1 },
        },
      }),
    ]);
    reply.header("X-Total-Count", total);
    const rows = orders.map((o) => ({
      id: o.id,
      code: o.code,
      status: o.status,
      deviceType: o.deviceType,
      brand: o.brand,
      model: o.model,
      fault: o.fault,
      customerName: o.customer.fullName,
      customerPhone: o.customer.phone,
      depositAmount: o.depositAmount,
      depositPaid: o.depositPaid,
      finalPrice: o.finalPrice,
      /** Lo que respondió el cliente a la cotización y aún no se resuelve. */
      quoteAnswer: o.status === "QUOTE_SENT" && (o.quotes[0]?.status === "APPROVED" || o.quotes[0]?.status === "REJECTED") ? o.quotes[0].status : null,
      /** Lo último que se cotizó, mientras el cliente no responda. */
      pendingPrice: o.status === "QUOTE_SENT" ? (o.quotes[0]?.total ?? null) : null,
      receivedAt: o.receivedAt,
      finishedAt: o.finishedAt,
      photoCount: o._count.attachments,
      coverPhotoId: o.attachments[0]?.id ?? null,
      ...urgencyFields(o),
    }));
    // Lo urgente primero (vencido, hoy, pronto); dentro de cada grupo, lo más reciente.
    const rank = (r: { urgency: Urgency | null }) => (r.urgency ? URGENCY_RANK[r.urgency] : 9);
    return rows.sort((a, b) => rank(a) - rank(b) || +new Date(b.receivedAt) - +new Date(a.receivedAt));
  });

  app.get("/orders/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const order = await prisma.order.findFirst({
      where: { id, tenantId: s.tid },
      include: {
        customer: true,
        quotes: { orderBy: { version: "asc" } },
        events: EVENTS,
        payments: { orderBy: { paidAt: "asc" } },
      },
    });
    if (!order) return reply.code(404).send({ error: "Orden no encontrada" });
    // Lo gastado en el equipo (repuestos y demás): es interno, nunca le llega al cliente.
    const costs = await listCosts(prisma, s.tid, order.id);
    const outbox = whatsappMode === "manual" ? (await listOutbox(prisma, s.tid, { orderId: order.id })).pending : [];
    return { ...order, outbox, costs, costTotal: totalCost(costs), photos: await listPhotos(prisma, s.tid, order.id), reminders: await listOrderReminders(prisma, s.tid, order.id), ...urgencyFields(order) };
  });

  // ---------- Fotos de los equipos ----------
  // El portal manda la foto en base64 dentro de un JSON (sin dependencias nuevas); 5 MB de imagen ≈ 7 MB en base64.
  app.get("/orders/:id/photos", async (req) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    return listPhotos(prisma, s.tid, id);
  });

  app.post("/orders/:id/photos", { bodyLimit: 8 * 1024 * 1024, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const body = z.object({ imageBase64: z.string().min(1).max(7_500_000), caption: z.string().max(200).optional() }).parse(req.body);
    const bytes = Buffer.from(body.imageBase64.replace(/^data:[^,]*,/, ""), "base64");
    const { photo, duplicate } = await addPhoto(prisma, s.tid, id, { bytes, source: "PORTAL", caption: body.caption, actorId: s.uid });
    return reply.code(duplicate ? 200 : 201).send(photo);
  });

  /** Entrega una foto o un archivo. El navegador lo guarda pero pregunta antes de usarlo (`no-cache` + ETag): la sesión y que
   * exista se comprueban siempre, así que tras cerrar sesión o borrarlo ya no se puede volver a ver, y la respuesta es un 304 liviano. */
  const sendFile = (req: FastifyRequest, reply: FastifyReply, file: { mimeType: string; sha256: string; data: Uint8Array; disposition?: string }) => {
    const etag = `"${file.sha256}"`;
    reply.header("ETag", etag).header("Cache-Control", "private, no-cache").header("Content-Security-Policy", "default-src 'none'; sandbox");
    if (req.headers["if-none-match"] === etag) return reply.code(304).send();
    return reply.header("Content-Type", file.mimeType).header("Content-Disposition", file.disposition ?? "inline").send(Buffer.from(file.data));
  };

  app.get("/photos/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { size } = z.object({ size: z.enum(["thumb", "full"]).default("full") }).parse(req.query);
    const photo = size === "thumb" ? await getPhotoThumb(prisma, s.tid, id) : await getPhoto(prisma, s.tid, id);
    return sendFile(req, reply, photo);
  });

  app.delete("/photos/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    await deletePhoto(prisma, s.tid, id, s.uid);
    return reply.code(204).send();
  });

  // ---------- Recordatorios (los envía el sistema; en el portal queda lo que necesita a una persona) ----------
  app.get("/reminders", async (req) => {
    const s = requireAuth(req);
    const q = z.object({ view: z.enum(["next", "sent"]).default("next") }).parse(req.query);
    return listReminders(prisma, s.tid, q.view);
  });
  // Burbuja de la pestaña Recordatorios.
  app.get("/reminders/count", async (req) => {
    const s = requireAuth(req);
    return { count: await countNeedsReminders(prisma, s.tid) };
  });
  const reminderId = (req: FastifyRequest) => z.object({ id: z.string().min(1) }).parse(req.params).id;
  app.post("/reminders/:id/complete", async (req, reply) => {
    const s = requireAuth(req);
    await completeReminder(prisma, s.tid, reminderId(req), new Date(), s.uid);
    return reply.code(204).send();
  });
  app.post("/reminders/:id/resolve", async (req, reply) => {
    const s = requireAuth(req);
    await resolveReminder(prisma, s.tid, reminderId(req), new Date(), s.uid);
    return reply.code(204).send();
  });
  app.post("/reminders/:id/snooze", async (req) => {
    const s = requireAuth(req);
    const b = z.object({ days: z.number().int().min(1).max(30) }).parse(req.body);
    return { dueAt: await snoozeReminder(prisma, s.tid, reminderId(req), b.days) };
  });
  app.post("/reminders/:id/dismiss", async (req, reply) => {
    const s = requireAuth(req);
    await dismissReminder(prisma, s.tid, reminderId(req), new Date(), s.uid);
    return reply.code(204).send();
  });

  // ---------- Conversaciones de WhatsApp ----------
  app.get("/conversations", async (req) => {
    const s = requireAuth(req);
    const q = z.object({ q: z.string().max(80).optional(), tel: z.string().max(20).optional(), id: z.string().max(40).optional() }).parse(req.query);
    return listConversations(prisma, s.tid, q);
  });

  // Cuántos chats piden ayuda: lo consulta el portal cada pocos segundos para la burbuja de la barra.
  app.get("/conversations/needs-help", async (req) => {
    const s = requireAuth(req);
    return { count: await prisma.conversation.count({ where: { tenantId: s.tid, needsHelp: true } }) };
  });

  app.get("/conversations/:id", async (req) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const q = z.object({ before: z.string().datetime().optional() }).parse(req.query);
    const [thread, conversation] = await Promise.all([
      getThread(prisma, s.tid, id, q.before ? new Date(q.before) : undefined),
      prisma.conversation.findFirst({ where: { id, tenantId: s.tid }, select: { id: true, phone: true, needsHelp: true, botPaused: true, escalationReason: true, customer: { select: { fullName: true } } } }),
    ]);
    return { conversation, ...thread };
  });

  // Archivo que manda el taller desde el chat (foto, video, documento, nota de voz), con texto opcional.
  app.post("/conversations/:id/files", { bodyLimit: 23 * 1024 * 1024, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const b = z
      .object({
        fileBase64: z.string().min(1).max(22_500_000, "El archivo pesa demasiado (máximo 16 MB)"),
        fileName: z.string().max(300).optional(),
        caption: z.string().max(4000).optional(),
        voice: z.boolean().optional(),
        replyToId: z.string().max(60).optional(),
      })
      .parse(req.body);
    const bytes = Buffer.from(b.fileBase64.slice(b.fileBase64.startsWith("data:") ? b.fileBase64.indexOf(",") + 1 : 0), "base64");
    const m = await sendAgentFile(prisma, s.tid, id, { bytes, fileName: b.fileName, caption: b.caption, voice: b.voice, replyToId: b.replyToId, sentById: s.uid });
    return reply.code(201).send({ id: m.id });
  });

  // El archivo de un mensaje: lo mandó el cliente por WhatsApp o el taller desde el portal.
  app.get("/messages/files/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const q = z.object({ size: z.enum(["thumb", "full"]).default("full"), download: z.literal("1").optional() }).parse(req.query);
    const f = await getMessageFile(prisma, s.tid, id, q.size);
    // Solo fotos, audios y videos se abren dentro del portal. Un documento de un cliente siempre se descarga.
    const inline = /^(image|audio|video)\//.test(f.mimeType) && !q.download;
    const name = f.fileName ? `; filename*=UTF-8''${encodeURIComponent(f.fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}` : "";
    const disposition = `${inline ? "inline" : "attachment"}${name}`;
    reply.header("Accept-Ranges", "bytes");
    // Los iPhone y iPad piden los audios y videos por pedazos; sin esto no los reproducen.
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (!range) return sendFile(req, reply, { ...f, disposition });
    const from = Number(range[1]);
    const to = Math.min(range[2] ? Number(range[2]) : Infinity, f.data.length - 1);
    if (from > to) return reply.code(416).header("Content-Range", `bytes */${f.data.length}`).send();
    reply.code(206).header("Content-Range", `bytes ${from}-${to}/${f.data.length}`);
    return sendFile(req, reply, { ...f, data: f.data.subarray(from, to + 1), disposition });
  });

  // Reaccionar con un emoji a un mensaje del cliente; vacío la quita.
  app.post("/messages/:id/reaction", async (req) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { emoji } = z.object({ emoji: z.string().max(40) }).parse(req.body);
    await reactToMessage(prisma, s.tid, id, emoji);
    return { ok: true };
  });

  app.post("/conversations/:id", async (req) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { action } = z.object({ action: z.enum(["pause", "resume", "resolve", "read", "unread"]) }).parse(req.body);
    const c = await updateConversation(prisma, s.tid, id, action);
    return { id: c.id, needsHelp: c.needsHelp, botPaused: c.botPaused, unread: c.unread };
  });

  app.post("/conversations/:id/messages", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { text, replyToId } = z.object({ text: z.string().max(4000), replyToId: z.string().max(60).optional() }).parse(req.body);
    const m = await sendAgentMessage(prisma, s.tid, id, text, s.uid, replyToId);
    return reply.code(201).send({ id: m.id, status: m.status });
  });

  // La ubicación del local (siempre la misma: no se puede mandar otra dirección desde aquí).
  app.post("/conversations/:id/location", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { replyToId } = z.object({ replyToId: z.string().max(60).optional() }).parse(req.body ?? {});
    const m = await sendShopLocation(prisma, s.tid, id, s.uid, replyToId);
    return reply.code(201).send({ id: m.id, status: m.status });
  });

  // ---------- Panel contable ----------
  app.get("/dashboard", async (req) => {
    const s = requireAuth(req);
    const today = bogotaDay(new Date());
    return getDashboard(prisma, s.tid, parseRange(req.query, today));
  });

  // Descarga del periodo para el contador (Excel o PDF): las mismas cifras y los mismos filtros que la pantalla.
  app.get("/dashboard/export", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const s = requireAuth(req);
    const { format } = z.object({ format: z.enum(["xlsx", "pdf"]) }).parse(req.query);
    const report = await buildReport(prisma, s.tid, parseRange(req.query, bogotaDay(new Date())));
    const file = format === "xlsx" ? reportToXlsx(report) : reportToPdf(report);
    return reply
      .header("Content-Type", format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf")
      .header("Content-Disposition", `attachment; filename="${reportFileName(report, format)}"`)
      .send(file);
  });

  // ---------- Gastos ----------
  app.get("/expenses", async (req) => {
    const s = requireAuth(req);
    const q = z.object({ from: day.optional(), to: day.optional() }).parse(req.query);
    const today = bogotaDay(new Date());
    const from = startOfBogotaDay(q.from ?? `${today.slice(0, 8)}01`);
    const to = new Date(startOfBogotaDay(q.to ?? today).getTime() + 86_400_000);
    const rows = await prisma.expense.findMany({ where: { tenantId: s.tid, spentAt: { gte: from, lt: to } }, orderBy: { spentAt: "desc" } });
    // Los gastos de un equipo muestran su código.
    const orders = await prisma.order.findMany({ where: { id: { in: rows.flatMap((r) => (r.orderId ? [r.orderId] : [])) }, tenantId: s.tid }, select: { id: true, code: true } });
    const codes = new Map(orders.map((o) => [o.id, o.code]));
    return rows.map((r) => ({ ...r, orderCode: r.orderId ? (codes.get(r.orderId) ?? null) : null }));
  });

  app.post("/expenses", async (req, reply) => {
    const s = requireAuth(req);
    const b = z
      .object({
        concept: z.string().trim().min(1).max(120),
        category: z.string().trim().max(40).optional(),
        amount: z.number().int().positive().max(100_000_000),
        spentAt: day.optional(),
        orderCode: z.string().max(10).optional(),
      })
      .parse(req.body);
    let orderId: string | null = null;
    if (b.orderCode) {
      const code = normalizeCode(b.orderCode);
      const order = code ? await prisma.order.findFirst({ where: { tenantId: s.tid, code }, orderBy: { receivedAt: "desc" } }) : null;
      if (!order) throw new DomainError(`No existe una orden con el código ${b.orderCode}`);
      orderId = order.id;
    }
    const expense = await prisma.expense.create({
      data: {
        tenantId: s.tid,
        concept: b.concept,
        category: b.category || null,
        amount: b.amount,
        orderId,
        spentAt: b.spentAt ? new Date(`${b.spentAt}T12:00:00-05:00`) : new Date(),
      },
    });
    return reply.code(201).send(expense);
  });

  app.patch("/expenses/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const b = z
      .object({
        concept: z.string().trim().min(1).max(120).optional(),
        category: z.string().trim().max(40).nullable().optional(),
        amount: z.number().int().positive().max(100_000_000).optional(),
        spentAt: day.optional(),
      })
      .refine((v) => Object.keys(v).length > 0, "No hay nada que cambiar")
      .parse(req.body);
    const found = await prisma.expense.findFirst({ where: { id, tenantId: s.tid } });
    if (!found) return reply.code(404).send({ error: "Gasto no encontrado" });
    return prisma.expense.update({
      where: { id },
      data: {
        ...(b.concept !== undefined && { concept: b.concept }),
        ...(b.amount !== undefined && { amount: b.amount }),
        ...(b.category !== undefined && { category: b.category || null }),
        ...(b.spentAt !== undefined && { spentAt: new Date(`${b.spentAt}T12:00:00-05:00`) }),
      },
    });
  });

  app.delete("/expenses/:id", async (req, reply) => {
    const s = requireAuth(req);
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { count } = await prisma.expense.deleteMany({ where: { id, tenantId: s.tid } });
    if (!count) return reply.code(404).send({ error: "Gasto no encontrado" });
    return { ok: true };
  });

  registerStoreRoutes(app, prisma, requireAuth);
  registerPriceListRoutes(app, prisma, requireAuth);
  registerUserRoutes(app, prisma, requireAuth);
  registerSystemRoutes(app, prisma, requireAuth, { manual: whatsappMode === "manual" });
  registerPushRoutes(app, prisma, requireAuth);
  registerOutboxRoutes(app, prisma, requireAuth);

  return app;
}
