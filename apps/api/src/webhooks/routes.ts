import type { FastifyInstance, FastifyRequest } from "fastify";
import type { MessageChannel, PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { safeEqual, verifyWhatsAppSignature } from "./verify.js";

/**
 * Webhook de WhatsApp con los controles de seguridad ya puestos (#8, R2, R13, R14).
 * La lógica se conecta por `handlers`; aquí solo entra lo que ya pasó:
 *   1. firma / secret token,
 *   2. validación de forma,
 *   3. negocio (por el número de WhatsApp que recibió el mensaje),
 *   4. deduplicación por id del evento.
 * Nunca se registran en logs los headers ni el cuerpo.
 */

export interface WebhookConfig {
  /** App Secret de la app de Meta: firma `X-Hub-Signature-256`. */
  whatsappAppSecret?: string;
  /** Token que se escribe en Meta al registrar el webhook (verificación GET con hub.challenge). */
  whatsappVerifyToken?: string;
}

export interface WhatsAppInbound {
  id: string;
  from: string; // sin "+", como lo manda Meta: 573001234567
  timestamp: number;
  /** Tipo de Meta: text, button, interactive, image, audio, reaction… */
  type: string;
  text: string | null;
  /** Lo que decía el botón que tocó («Aprobar»). */
  buttonText?: string | null;
  /** Pie de la foto, el video o el archivo. */
  caption?: string | null;
  /** Foto, audio, video, archivo o sticker: su id en Meta, con el que se baja. */
  media?: { id: string; kind: "image" | "video" | "audio" | "voice" | "document" | "sticker"; name?: string };
  /** Id (en WhatsApp) del mensaje al que responde. */
  replyTo?: string;
  /** Id (en WhatsApp) del mensaje al que reaccionó. */
  reactionTo?: string;
  place?: { latitude: number; longitude: number; name?: string | null; address?: string | null };
  contacts?: { name: string; phones: string[] }[];
  /** Emoji con el que reaccionó (vacío si quitó la reacción). */
  reaction?: string | null;
  /** Payload del botón pulsado (debe llevar el id de la cotización, ver QuoteAnswerGuard). */
  buttonPayload: string | null;
}

export interface WhatsAppStatus {
  id: string; // id del mensaje enviado
  status: string; // sent, delivered, read, failed
  recipient: string;
  timestamp: number;
}

export interface WebhookHandlers {
  whatsappMessage?(msg: WhatsAppInbound, ctx: { tenantId: string }): Promise<void>;
  whatsappStatus?(st: WhatsAppStatus, ctx: { tenantId: string }): Promise<void>;
}

/** El carácter nulo no se puede guardar en Postgres. En los webhooks no se rechaza (el proveedor reintentaría el mismo mensaje sin fin): se limpia. */
const clean = (v: string | null | undefined): string | null => (v == null ? null : v.replaceAll("\u0000", ""));

const BODY_LIMIT = 256 * 1024;
const RATE = { max: 300, timeWindow: "1 minute" };

// ---- Forma mínima de los payloads (lo demás se ignora) ----
const waMedia = z.object({ id: z.string().max(200).optional(), mime_type: z.string().max(200).optional(), caption: z.string().max(4096).optional(), filename: z.string().max(1000).optional(), voice: z.boolean().optional() }).optional();
const waMessage = z.object({
  id: z.string().min(1).max(200),
  from: z.string().regex(/^\d{8,15}$/),
  timestamp: z.coerce.number().int().positive(),
  type: z.string().max(40),
  text: z.object({ body: z.string().max(4096) }).optional(),
  button: z.object({ payload: z.string().max(256).optional(), text: z.string().max(256).optional() }).optional(),
  interactive: z
    .object({
      button_reply: z.object({ id: z.string().max(256), title: z.string().max(256).optional() }).optional(),
    })
    .optional(),
  image: waMedia,
  video: waMedia,
  audio: waMedia,
  document: waMedia,
  sticker: waMedia,
  reaction: z.object({ message_id: z.string().max(200).optional(), emoji: z.string().max(40).optional() }).optional(),
  context: z.object({ id: z.string().max(200).optional() }).optional(),
  location: z.object({ latitude: z.number(), longitude: z.number(), name: z.string().max(1000).optional(), address: z.string().max(1000).optional() }).optional(),
  contacts: z
    .array(z.object({ name: z.object({ formatted_name: z.string().max(300) }), phones: z.array(z.object({ phone: z.string().max(60).optional() })).max(20).optional() }))
    .max(20)
    .optional(),
});
const waStatus = z.object({
  id: z.string().min(1).max(200),
  status: z.string().max(20),
  recipient_id: z.string().regex(/^\d{8,15}$/),
  timestamp: z.coerce.number().int().positive(),
});
const whatsappBody = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              field: z.string(),
              value: z.object({
                metadata: z.object({ phone_number_id: z.string().min(1).max(64) }).optional(),
                messages: z.array(z.unknown()).max(100).optional(),
                statuses: z.array(z.unknown()).max(100).optional(),
              }),
            }),
          )
          .max(50),
      }),
    )
    .max(50),
});

/** El archivo del mensaje. Una imagen enviada «como archivo» se trata como foto, para que se vea en el chat. */
function mediaOf(m: z.infer<typeof waMessage>): WhatsAppInbound["media"] {
  if (m.document?.id) {
    const kind = /^image\/(jpeg|png|webp)$/i.test(m.document.mime_type ?? "") ? "image" : "document";
    return { id: m.document.id, kind, name: clean(m.document.filename) ?? undefined };
  }
  if (m.audio?.id) return { id: m.audio.id, kind: m.audio.voice ? "voice" : "audio" };
  if (m.image?.id) return { id: m.image.id, kind: "image" };
  if (m.video?.id) return { id: m.video.id, kind: "video" };
  if (m.sticker?.id) return { id: m.sticker.id, kind: "sticker" };
  return undefined;
}

/** Registra el evento; false si ya se había recibido (reintento o reenvío). */
async function firstTime(prisma: PrismaClient, channel: MessageChannel, externalId: string): Promise<boolean> {
  try {
    await prisma.inboundEvent.create({ data: { channel, externalId } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
    throw e;
  }
}

/** Si el procesamiento falla, se olvida el evento para que el reintento del proveedor sí se procese. */
async function forget(prisma: PrismaClient, channel: MessageChannel, externalId: string) {
  await prisma.inboundEvent.deleteMany({ where: { channel, externalId } });
}

/** Cuánto se recuerda un evento recibido: de sobra para los reintentos de WhatsApp. */
const INBOUND_KEEP_MS = 30 * 86_400_000;

/** La tabla de eventos ya procesados solo sirve para descartar repetidos: lo viejo se borra. */
export async function pruneInboundEvents(prisma: PrismaClient, now = new Date()): Promise<number> {
  const { count } = await prisma.inboundEvent.deleteMany({ where: { receivedAt: { lt: new Date(now.getTime() - INBOUND_KEEP_MS) } } });
  return count;
}

export async function registerWebhooks(
  app: FastifyInstance,
  prisma: PrismaClient,
  config: WebhookConfig,
  handlers: WebhookHandlers = {},
): Promise<void> {
  // Fastify exige que el plugin sea async o reciba `done`; este no espera nada.
  // eslint-disable-next-line @typescript-eslint/require-await
  await app.register(async (scope) => {
    // En este ámbito el JSON se recibe como bytes: la firma de WhatsApp se calcula sobre el cuerpo crudo.
    scope.removeContentTypeParser("application/json");
    scope.addContentTypeParser("application/json", { parseAs: "buffer", bodyLimit: BODY_LIMIT }, (_req, body, done) => done(null, body));

    const parseJson = (req: FastifyRequest): unknown => {
      try {
        return JSON.parse((req.body as Buffer).toString("utf8"));
      } catch {
        return undefined;
      }
    };

    // ---------- WhatsApp ----------
    if (config.whatsappAppSecret && config.whatsappVerifyToken) {
      const appSecret = config.whatsappAppSecret;
      const verifyToken = config.whatsappVerifyToken;

      // Verificación al registrar el webhook en Meta.
      scope.get("/webhooks/whatsapp", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
        const q = z
          .object({ "hub.mode": z.string(), "hub.verify_token": z.string(), "hub.challenge": z.string().max(200) })
          .safeParse(req.query);
        if (!q.success || q.data["hub.mode"] !== "subscribe" || !safeEqual(q.data["hub.verify_token"], verifyToken)) {
          return reply.code(403).send();
        }
        return reply.type("text/plain").send(q.data["hub.challenge"]);
      });

      scope.post("/webhooks/whatsapp", { config: { rateLimit: RATE } }, async (req, reply) => {
        if (!Buffer.isBuffer(req.body) || !verifyWhatsAppSignature(req.body, req.headers["x-hub-signature-256"], appSecret)) {
          req.log.warn({ ip: req.ip }, "webhook de WhatsApp con firma inválida");
          return reply.code(401).send();
        }
        const parsed = whatsappBody.safeParse(parseJson(req));
        if (!parsed.success) return reply.code(200).send();

        for (const entry of parsed.data.entry) {
          for (const change of entry.changes) {
            const numberId = change.value.metadata?.phone_number_id;
            if (change.field !== "messages" || !numberId) continue;
            const tenant = await prisma.tenant.findFirst({ where: { whatsappNumberId: numberId }, select: { id: true } });
            if (!tenant) {
              req.log.warn({ numberId }, "WhatsApp: número del negocio desconocido");
              continue;
            }
            const ctx = { tenantId: tenant.id };

            for (const raw of change.value.messages ?? []) {
              const m = waMessage.safeParse(raw);
              if (!m.success) {
                // Sin el contenido: solo para saber que llegó algo que no se pudo leer.
                req.log.warn({ numberId }, "WhatsApp: mensaje con forma desconocida");
                continue;
              }
              if (!(await firstTime(prisma, "WHATSAPP", `msg:${m.data.id}`))) continue;
              const msg: WhatsAppInbound = {
                id: m.data.id,
                from: m.data.from,
                timestamp: m.data.timestamp,
                type: m.data.type,
                text: clean(m.data.text?.body),
                buttonText: clean(m.data.interactive?.button_reply?.title ?? m.data.button?.text),
                caption: clean(m.data.image?.caption ?? m.data.video?.caption ?? m.data.document?.caption),
                media: mediaOf(m.data),
                replyTo: m.data.context?.id,
                reactionTo: m.data.reaction?.message_id,
                place: m.data.location && { ...m.data.location, name: clean(m.data.location.name), address: clean(m.data.location.address) },
                contacts: m.data.contacts?.map((c) => ({ name: clean(c.name.formatted_name) ?? "", phones: (c.phones ?? []).flatMap((p) => clean(p.phone) ?? []) })),
                reaction: clean(m.data.reaction?.emoji),
                buttonPayload: clean(m.data.interactive?.button_reply?.id ?? m.data.button?.payload),
              };
              try {
                await handlers.whatsappMessage?.(msg, ctx);
              } catch (e) {
                await forget(prisma, "WHATSAPP", `msg:${m.data.id}`);
                throw e;
              }
            }
            for (const raw of change.value.statuses ?? []) {
              const s = waStatus.safeParse(raw);
              if (!s.success) continue;
              // Un mismo mensaje pasa por varios estados: se deduplica por mensaje + estado.
              const key = `st:${s.data.id}:${s.data.status}`;
              if (!(await firstTime(prisma, "WHATSAPP", key))) continue;
              try {
                await handlers.whatsappStatus?.(
                  { id: s.data.id, status: s.data.status, recipient: s.data.recipient_id, timestamp: s.data.timestamp },
                  ctx,
                );
              } catch (e) {
                await forget(prisma, "WHATSAPP", key);
                throw e;
              }
            }
          }
        }
        return reply.code(200).send();
      });
    }
  });
}
