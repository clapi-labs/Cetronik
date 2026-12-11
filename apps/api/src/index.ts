import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { loadWebhookConfig } from "./webhooks/config.js";
import { pruneInboundEvents, registerWebhooks } from "./webhooks/routes.js";
import { handleTelegramUpdate } from "./bot/engine.js";
import { sendMorningDigests } from "./services/digest.js";
import { dispatchDueReminders } from "./services/reminders.js";
import { runRetention } from "./services/privacy.js";
import { Watchdog } from "./services/watchdog.js";
import { createTelegramApi, isBotToken } from "./bot/telegram.js";

const config = loadConfig();
const prisma = new PrismaClient();
const app = await buildApp(prisma, config);
const webhookConfig = loadWebhookConfig();
const botToken = process.env.TELEGRAM_BOT_TOKEN;
if (webhookConfig.telegramSecret && !(botToken && isBotToken(botToken))) {
  throw new Error("Con TELEGRAM_WEBHOOK_SECRET hace falta un TELEGRAM_BOT_TOKEN válido (el que entrega BotFather)");
}
// El bot de Telegram (Daniel): registrar equipos y pasar etapas. Sin token y secreto no hay ruta ni bot.
const telegramApi = botToken ? createTelegramApi(botToken) : null;
await registerWebhooks(app, prisma, webhookConfig, {
  ...(telegramApi
    ? { telegram: (msg, ctx) => handleTelegramUpdate({ prisma, api: telegramApi, log: (m) => app.log.warn(m) }, msg, ctx) }
    : {}),
});

// Resumen de la mañana para Daniel: se revisa cada minuto y sale una sola vez por día (services/digest.ts).
const digestTimer = telegramApi
  ? setInterval(() => void sendMorningDigests(prisma, telegramApi, new Date(), (m) => app.log.warn(m)).catch((e: unknown) => app.log.error(e)), 60_000)
  : null;

// Recordatorios al cliente: cada minuto, en horario de atención, se envían los vencidos (services/reminders.ts).
const remindersTimer = setInterval(
  () => void dispatchDueReminders(prisma, new Date(), { log: (m) => app.log.warn(m) }).catch((e: unknown) => app.log.error(e)),
  60_000,
);

// Vigilante: cada minuto comprueba la base y el resumen de la mañana, y avisa por Telegram a quien administra.
// Sin ALERT_TELEGRAM_CHAT_ID (o sin bot) el aviso queda solo en los logs.
const alertTo = config.ALERT_TELEGRAM_CHAT_ID;
const watchdog = new Watchdog(prisma, async (message) => {
  app.log.error(message);
  if (telegramApi && alertTo) await telegramApi.send(alertTo, message);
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
  if (digestTimer) clearInterval(digestTimer);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

await app.listen({ port: config.PORT, host: config.HOST });
