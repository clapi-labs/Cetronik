import type { FastifyInstance, FastifyRequest } from "fastify";
import type { MessageChannel, PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { safeEqual, verifyTelegramSecret, verifyWhatsAppSignature } from "./verify.js";

/**
 * Webhooks de Telegram y WhatsApp con los controles de seguridad ya puestos (#8, R1, R2, R13, R14).
 * La lógica del bot se conecta por `handlers`; aquí solo entra lo que ya pasó:
 *   1. firma / secret token,
 *   2. validación de forma,
 *   3. negocio y chat autorizados,
 *   4. deduplicación por id del evento.
 * Nunca se registran en logs los headers ni el cuerpo.
 */

export interface WebhookConfig {
  /** `secret_token` con el que se registró el webhook de Telegram (setWebhook). */
  telegramSecret?: string;
  /** App Secret de la app de Meta: firma `X-Hub-Signature-256`. */
  whatsappAppSecret?: string;
  /** Token que se escribe en Meta al registrar el webhook (verificación GET con hub.challenge). */
  whatsappVerifyToken?: string;
}

export interface TelegramMessage {
  updateId: number;
  chatId: string;
  text: string | null;
  callbackData: string | null;
  /** id del botón pulsado: hay que responderlo (answerCallbackQuery) para que Telegram quite el reloj del botón. */
  callbackId?: string | null;
  /** Pie de la foto: ahí Daniel escribe el código del equipo. */
  caption?: string | null;
  /** La foto (o imagen enviada como archivo) de mayor tamaño, lista para descargar con getFile. */
  photo?: { fileId: string; size: number | null } | null;
  /** Álbum: Telegram manda cada foto por separado con el mismo id. */
  mediaGroupId?: string | null;
}

export interface WhatsAppInbound {
  id: string;
  from: string; // sin "+", como lo manda Meta: 573001234567
  timestamp: number;
  text: string | null;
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
  telegram?(msg: TelegramMessage, ctx: { tenantId: string }): Promise<void>;
  whatsappMessage?(msg: WhatsAppInbound, ctx: { tenantId: string }): Promise<void>;
  whatsappStatus?(st: WhatsAppStatus, ctx: { tenantId: string }): Promise<void>;
}

/** El carácter nulo no se puede guardar en Postgres. En los webhooks no se rechaza (el proveedor reintentaría el mismo mensaje sin fin): se limpia. */
const clean = (v: string | null | undefined): string | null => (v == null ? null : v.replaceAll("\u0000", ""));

const BODY_LIMIT = 256 * 1024;
const RATE = { max: 300, timeWindow: "1 minute" };

// ---- Forma mínima de los payloads (lo demás se ignora) ----
const telegramUpdate = z.object({
  update_id: z.number().int().nonnegative(),
  message: z
    .object({
      chat: z.object({ id: z.number().int() }),
      text: z.string().max(4096).optional(),
      caption: z.string().max(1024).optional(),
      media_group_id: z.string().max(64).optional(),
      // Telegram manda la misma foto en varios tamaños; el último es el mayor.
      photo: z.array(z.object({ file_id: z.string().min(1).max(300), file_size: z.number().int().nonnegative().optional() })).max(10).optional(),
      // Una imagen enviada «como archivo» (sin comprimir) llega como documento.
      document: z.object({ file_id: z.string().min(1).max(300), file_size: z.number().int().nonnegative().optional(), mime_type: z.string().max(100).optional() }).optional(),
    })
    .optional(),
  callback_query: z
    .object({
      id: z.string().max(100).optional(),
      data: z.string().max(64).optional(),
      message: z.object({ chat: z.object({ id: z.number().int() }) }).optional(),
    })
    .optional(),
});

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

/** La foto a guardar: la de mayor tamaño, o el documento si es una imagen. */
function pickPhoto(m: z.infer<typeof telegramUpdate>["message"]): TelegramMessage["photo"] {
  const biggest = m?.photo?.at(-1);
  if (biggest) return { fileId: biggest.file_id, size: biggest.file_size ?? null };
  if (m?.document && /^image\//i.test(m.document.mime_type ?? "")) return { fileId: m.document.file_id, size: m.document.file_size ?? null };
  return null;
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

/** Cuánto se recuerda un evento recibido: de sobra para los reintentos de Telegram y WhatsApp. */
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

    // ---------- Telegram ----------
    if (config.telegramSecret) {
      const secret = config.telegramSecret;
      scope.post("/webhooks/telegram", { config: { rateLimit: RATE } }, async (req, reply) => {
        if (!verifyTelegramSecret(req.headers["x-telegram-bot-api-secret-token"], secret)) {
          req.log.warn({ ip: req.ip }, "webhook de Telegram con secret token inválido");
          return reply.code(401).send();
        }
        const parsed = telegramUpdate.safeParse(parseJson(req));
        // Forma desconocida: 200 para que Telegram no reintente algo que nunca se va a poder procesar.
        if (!parsed.success) return reply.code(200).send();
        const u = parsed.data;
        const chat = u.message?.chat.id ?? u.callback_query?.message?.chat.id;
        if (chat === undefined) return reply.code(200).send();
        const chatId = String(chat);

        const tenant = await prisma.tenant.findFirst({ where: { telegramChatIds: { has: chatId } }, select: { id: true } });
        if (!tenant) {
          // Solo los chats autorizados usan el bot: todo lo demás se ignora y queda registrado.
          req.log.warn({ chatId }, "Telegram: chat no autorizado");
          return reply.code(200).send();
        }
        const externalId = String(u.update_id);
        if (!(await firstTime(prisma, "TELEGRAM", externalId))) return reply.code(200).send();
        try {
          await handlers.telegram?.(
            {
              updateId: u.update_id,
              chatId,
              text: clean(u.message?.text),
              callbackData: u.callback_query?.data ?? null,
              callbackId: u.callback_query?.id ?? null,
              caption: clean(u.message?.caption),
              photo: pickPhoto(u.message),
              mediaGroupId: u.message?.media_group_id ?? null,
            },
            { tenantId: tenant.id },
          );
        } catch (e) {
          await forget(prisma, "TELEGRAM", externalId);
          throw e;
        }
        return reply.code(200).send();
      });
    }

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
              if (!m.success || !(await firstTime(prisma, "WHATSAPP", `msg:${m.data.id}`))) continue;
              const msg: WhatsAppInbound = {
                id: m.data.id,
                from: m.data.from,
                timestamp: m.data.timestamp,
                text: clean(m.data.text?.body),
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
