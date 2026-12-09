import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4010),
  // Interfaz donde escucha la API. Por defecto solo local: el portal le llega por el proxy de Next.
  // En un contenedor usar 0.0.0.0 SOLO si la red es interna y el puerto no se publica.
  HOST: z.string().default("127.0.0.1"),
  DATABASE_URL: z.string().min(1),
  // Firma las sesiones del portal. Obligatorio y largo en producción.
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET debe tener al menos 32 caracteres"),
  // IPs (separadas por coma) del proxy en el que se confía para leer X-Forwarded-For, p. ej. el servidor de Next.
  // Sin esto la API ve siempre la IP del proxy y el límite de intentos por IP se vuelve global.
  TRUST_PROXY: z.string().optional(),
  // Chat de Telegram de quien administra el sistema: ahí llegan los avisos de servicio caído (distinto del chat de Daniel).
  // Vacío cuenta como «no configurado» (así lo pasa Docker Compose cuando la variable no tiene valor).
  ALERT_TELEGRAM_CHAT_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^-?\d{4,20}$/, "ALERT_TELEGRAM_CHAT_ID debe ser un número de chat de Telegram").optional()),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuración inválida: ${detail}`);
  }
  if (parsed.data.NODE_ENV === "production") assertProductionSafe(parsed.data);
  return parsed.data;
}

/** Credenciales de desarrollo que nunca deben llegar a producción. */
function assertProductionSafe(config: Config) {
  const problems: string[] = [];
  let db: URL | null = null;
  try {
    db = new URL(config.DATABASE_URL);
  } catch {
    problems.push("DATABASE_URL no es una URL válida");
  }
  if (db) {
    if (decodeURIComponent(db.password) === "cetronik" || db.password.length < 16) problems.push("la contraseña de la base de datos es la de desarrollo o tiene menos de 16 caracteres");
    const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(db.hostname);
    const ssl = db.searchParams.get("sslmode");
    if (!local && ssl !== "require" && ssl !== "verify-full") problems.push("la base de datos remota debe usar sslmode=require o verify-full");
  }
  if (problems.length) throw new Error(`Configuración insegura para producción: ${problems.join("; ")}`);
}
