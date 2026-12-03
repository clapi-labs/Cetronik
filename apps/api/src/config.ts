import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4010),
  DATABASE_URL: z.string().min(1),
  // Firma las sesiones del portal. Obligatorio y largo en producción.
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET debe tener al menos 32 caracteres"),
  // IPs (separadas por coma) del proxy en el que se confía para leer X-Forwarded-For, p. ej. el servidor de Next.
  // Sin esto la API ve siempre la IP del proxy y el límite de intentos por IP se vuelve global.
  TRUST_PROXY: z.string().optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuración inválida: ${detail}`);
  }
  return parsed.data;
}
