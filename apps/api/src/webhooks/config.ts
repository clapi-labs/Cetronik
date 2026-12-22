import { z } from "zod";
import type { WebhookConfig } from "./routes.js";

const secret = (name: string) =>
  z.string().min(32, `${name} debe tener al menos 32 caracteres aleatorios`).optional();

const schema = z.object({
  WHATSAPP_APP_SECRET: z.string().min(16, "WHATSAPP_APP_SECRET no parece un App Secret de Meta").optional(),
  WHATSAPP_VERIFY_TOKEN: secret("WHATSAPP_VERIFY_TOKEN"),
});

/** El webhook solo se registra si sus secretos están configurados: sin ellos, la ruta no existe. */
export function loadWebhookConfig(env: NodeJS.ProcessEnv = process.env): WebhookConfig {
  const empty = (v: string | undefined) => (v ? v : undefined);
  const parsed = schema.safeParse({
    WHATSAPP_APP_SECRET: empty(env.WHATSAPP_APP_SECRET),
    WHATSAPP_VERIFY_TOKEN: empty(env.WHATSAPP_VERIFY_TOKEN),
  });
  if (!parsed.success) throw new Error(`Configuración de webhooks inválida: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  const c = parsed.data;
  if (!!c.WHATSAPP_APP_SECRET !== !!c.WHATSAPP_VERIFY_TOKEN) {
    throw new Error("Configuración de webhooks inválida: WHATSAPP_APP_SECRET y WHATSAPP_VERIFY_TOKEN van juntos");
  }
  return { whatsappAppSecret: c.WHATSAPP_APP_SECRET, whatsappVerifyToken: c.WHATSAPP_VERIFY_TOKEN };
}
