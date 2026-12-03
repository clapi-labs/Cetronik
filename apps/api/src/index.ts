import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { loadWebhookConfig } from "./webhooks/config.js";
import { registerWebhooks } from "./webhooks/routes.js";
import { handleTelegramUpdate } from "./bot/engine.js";
import { sendMorningDigests } from "./services/digest.js";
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

const shutdown = async () => {
  if (digestTimer) clearInterval(digestTimer);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

await app.listen({ port: config.PORT, host: config.HOST });
