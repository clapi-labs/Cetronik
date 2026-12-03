import { z } from "zod";
import type { WebhookConfig } from "./routes.js";

const secret = (name: string) =>
  z.string().min(32, `${name} debe tener al menos 32 caracteres aleatorios`).optional();

// Telegram solo acepta A-Z, a-z, 0-9, _ y - en secret_token (máx. 256).
const schema = z.object({
  TELEGRAM_WEBHOOK_SECRET: secret("TELEGRAM_WEBHOOK_SECRET").refine((v) => !v || /^[A-Za-z0-9_-]{32,256}$/.test(v), "TELEGRAM_WEBHOOK_SECRET solo admite letras, números, _ y -"),
  WHATSAPP_APP_SECRET: z.string().min(16, "WHATSAPP_APP_SECRET no parece un App Secret de Meta").optional(),
  WHATSAPP_VERIFY_TOKEN: secret("WHATSAPP_VERIFY_TOKEN"),
});

/** Cada webhook solo se registra si su secreto está configurado: sin secreto, la ruta no existe. */
export function loadWebhookConfig(env: NodeJS.ProcessEnv = process.env): WebhookConfig {
  const empty = (v: string | undefined) => (v ? v : undefined);
  const parsed = schema.safeParse({
    TELEGRAM_WEBHOOK_SECRET: empty(env.TELEGRAM_WEBHOOK_SECRET),
    WHATSAPP_APP_SECRET: empty(env.WHATSAPP_APP_SECRET),
    WHATSAPP_VERIFY_TOKEN: empty(env.WHATSAPP_VERIFY_TOKEN),
  });
  if (!parsed.success) throw new Error(`Configuración de webhooks inválida: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  const c = parsed.data;
  if (!!c.WHATSAPP_APP_SECRET !== !!c.WHATSAPP_VERIFY_TOKEN) {
    throw new Error("Configuración de webhooks inválida: WHATSAPP_APP_SECRET y WHATSAPP_VERIFY_TOKEN van juntos");
  }
  return { telegramSecret: c.TELEGRAM_WEBHOOK_SECRET, whatsappAppSecret: c.WHATSAPP_APP_SECRET, whatsappVerifyToken: c.WHATSAPP_VERIFY_TOKEN };
}
