import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { loadWebhookConfig } from "./webhooks/config.js";
import { registerWebhooks } from "./webhooks/routes.js";

const config = loadConfig();
const prisma = new PrismaClient();
const app = await buildApp(prisma, config);
// Los handlers del bot se conectan aquí cuando se construya (fase 1 y 2); sin ellos, los eventos válidos solo se registran.
await registerWebhooks(app, prisma, loadWebhookConfig());

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

await app.listen({ port: config.PORT, host: config.HOST });
