import { createHmac, timingSafeEqual } from "node:crypto";

export interface SessionPayload {
  uid: string;
  tid: string;
  sv: number; // versión de sesión del usuario: si cambia (cerrar todas, cambio de contraseña) el token deja de servir
  /** Sesión (dispositivo) en la base: cerrarla invalida el token. Falta solo en tokens emitidos antes de que existiera. */
  sid?: string;
  exp: number; // epoch en segundos
}

export const SESSION_COOKIE = "cetronik_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 días: el dueño usa el celular a diario

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest();

export function createSession(payload: Omit<SessionPayload, "exp">, secret: string, now = Date.now()): string {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS }));
  return `${body}.${b64(sign(body, secret))}`;
}

export function readSession(token: string | undefined, secret: string, now = Date.now()): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.exp !== "number" || payload.exp * 1000 < now) return null;
    if (typeof payload.sv !== "number" || typeof payload.uid !== "string" || typeof payload.tid !== "string") return null;
    if (payload.sid !== undefined && typeof payload.sid !== "string") return null;
    return payload;
  } catch {
    return null;
  }
}
