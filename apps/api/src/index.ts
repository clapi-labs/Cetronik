import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { loadWebhookConfig } from "./webhooks/config.js";
import { pruneInboundEvents, registerWebhooks } from "./webhooks/routes.js";
import { dispatchDueReminders } from "./services/reminders.js";
import { runRetention } from "./services/privacy.js";
import { Watchdog } from "./services/watchdog.js";
import { receiveWhatsApp, receiveWhatsAppStatus } from "./services/inbound.js";
import { fetchPendingMedia } from "./services/messageMedia.js";
import { createWhatsAppMediaApi } from "./webhooks/whatsappMedia.js";
import { createWhatsAppSendApi } from "./webhooks/whatsappSend.js";
import { dispatchOutbound } from "./services/outbound.js";
import { failedPush, notify, outboxPush } from "./services/push.js";
import { countOutbox } from "./services/outbox.js";

const config = loadConfig();
const prisma = new PrismaClient();
const app = await buildApp(prisma, config);
const webhookConfig = loadWebhookConfig();
// Para bajar las fotos, audios y archivos que mandan los clientes. Sin token el mensaje igual entra a Chats, pero el archivo no se ve.
const mediaToken = process.env.WHATSAPP_ACCESS_TOKEN;
const whatsappMedia = mediaToken ? createWhatsAppMediaApi(mediaToken) : null;
if (webhookConfig.whatsappAppSecret && !whatsappMedia) app.log.warn("Falta WHATSAPP_ACCESS_TOKEN: los archivos que manden los clientes no se podrán ver");
await registerWebhooks(app, prisma, webhookConfig, {
  // Un cliente escribe: se guarda en Chats para que lo atienda una persona. El sistema no le contesta nada.
  whatsappMessage: async (msg, ctx) => {
    await receiveWhatsApp(prisma, msg, ctx, { media: whatsappMedia, log: (m) => app.log.warn(m), notify: (push) => void notify(prisma, ctx.tenantId, push, { log: (m) => app.log.warn(m) }) });
  },
  whatsappStatus: (st, ctx) => receiveWhatsAppStatus(prisma, st, ctx),
});

const manual = config.WHATSAPP_MODE === "manual";
const pushOutbox = async (tenantId: string) => {
  const count = await countOutbox(prisma, tenantId);
  if (count) await notify(prisma, tenantId, outboxPush(count), { log: (m) => app.log.warn(m) });
};

// Recordatorios al cliente: cada minuto, en horario de atención, se envían los vencidos (services/reminders.ts).
const remindersTimer = setInterval(
  () =>
    void dispatchDueReminders(prisma, new Date(), {
      log: (m) => app.log.warn(m),
      // En modo manual hay que avisarle a una persona que tiene mensajes por enviar.
      onQueued: manual ? (tenantId) => void pushOutbox(tenantId) : undefined,
    }).catch((e: unknown) => app.log.error(e)),
  60_000,
);

// Archivos de clientes que no se pudieron bajar a la primera (red o Meta caídos): se reintentan.
const mediaTimer = whatsappMedia
  ? setInterval(() => void fetchPendingMedia(prisma, whatsappMedia, { log: (m) => app.log.warn(m) }).catch((e: unknown) => app.log.error(e)), 60_000)
  : null;

// Mensajes en cola (avisos y chat): salen cada 2 segundos. En modo manual o sin token no se envía nada.
const whatsappSend = mediaToken && !manual ? createWhatsAppSendApi(mediaToken) : null;
let sending = false;
const sendTimer = whatsappSend
  ? setInterval(() => {
      if (sending) return;
      sending = true;
      void dispatchOutbound(prisma, whatsappSend, new Date(), {
        log: (m) => app.log.warn(m),
        onFail: (tenantId, phone) => void notify(prisma, tenantId, failedPush(phone), { log: (m) => app.log.warn(m) }),
      })
        .catch((e: unknown) => app.log.error(e))
        .finally(() => (sending = false));
    }, 2_000)
  : null;

// Vigilante: cada minuto comprueba la base; si cae o vuelve, queda en los logs como error.
const watchdog = new Watchdog(prisma, (message) => {
  app.log.error(message);
  return Promise.resolve();
});
const watchdogTimer = setInterval(() => void watchdog.check().catch((e: unknown) => app.log.error(e)), 60_000);

// Conservación de datos (Ley 1581): al arrancar y cada 6 horas se anonimizan los clientes cuyo plazo venció.
const retention = () => {
  void runRetention(prisma, new Date(), (m) => app.log.info(m)).catch((e: unknown) => app.log.error(e));
  void pruneInboundEvents(prisma).catch((e: unknown) => app.log.error(e));
};
retention();
const retentionTimer = setInterval(retention, 6 * 3_600_000);

const shutdown = async () => {
  clearInterval(retentionTimer);
  clearInterval(watchdogTimer);
  clearInterval(remindersTimer);
  if (mediaTimer) clearInterval(mediaTimer);
  if (sendTimer) clearInterval(sendTimer);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

await app.listen({ port: config.PORT, host: config.HOST });
