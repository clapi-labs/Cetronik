import { createHmac, timingSafeEqual } from "node:crypto";

/** Compara dos textos en tiempo constante (no revela cuántos caracteres coinciden). */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/**
 * Telegram: al registrar el webhook con `secret_token`, Telegram envía ese valor en
 * `X-Telegram-Bot-Api-Secret-Token` en cada update. Sin esto, cualquiera puede enviar un update falso
 * con el chat id de Daniel (R1).
 */
export function verifyTelegramSecret(header: string | string[] | undefined, secret: string): boolean {
  return typeof header === "string" && header.length > 0 && safeEqual(header, secret);
}

/**
 * WhatsApp Cloud API: `X-Hub-Signature-256: sha256=<hex>` es el HMAC-SHA256 del cuerpo CRUDO con el App Secret
 * de Meta. Hay que calcularlo sobre los bytes tal como llegaron, antes de parsear el JSON (R2).
 */
export function verifyWhatsAppSignature(rawBody: Buffer, header: string | string[] | undefined, appSecret: string): boolean {
  if (typeof header !== "string" || !header.startsWith("sha256=")) return false;
  const given = header.slice("sha256=".length);
  if (!/^[0-9a-f]{64}$/i.test(given)) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  return safeEqual(given.toLowerCase(), expected);
}

export function signWhatsAppBody(rawBody: Buffer | string, appSecret: string): string {
  return `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
}
