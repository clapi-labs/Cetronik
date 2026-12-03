/** Cliente mínimo de la Bot API de Telegram (solo lo que usa el bot). Sin dependencias: fetch. Sin botones: el bot solo conversa con texto. */

export interface TelegramApi {
  /** `html: true` solo para el bloque de plantilla (<pre>), que Telegram deja copiar con un toque. */
  send(chatId: string, text: string, opts?: { html?: boolean }): Promise<void>;
}

type Fetch = typeof fetch;

export function createTelegramApi(token: string, fetchImpl: Fetch = fetch): TelegramApi {
  return {
    async send(chatId, text, opts) {
      const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, ...(opts?.html ? { parse_mode: "HTML" } : {}) }),
        signal: AbortSignal.timeout(10_000),
      });
      // Nunca se incluye la URL (lleva el token) ni el texto enviado.
      if (!res.ok) throw new Error(`Telegram sendMessage respondió ${res.status}`);
    },
  };
}

/** Texto de un token con forma válida (123456:ABC…); para rechazar a tiempo un valor mal pegado. */
export const isBotToken = (t: string) => /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/.test(t);

/** Registra el webhook en Telegram (una vez, al desplegar). Ver docs/WEBHOOKS_SECURITY.md §1. */
export async function setWebhook(token: string, url: string, secret: string, fetchImpl: Fetch = fetch): Promise<void> {
  if (!url.startsWith("https://")) throw new Error("Telegram solo acepta webhooks HTTPS");
  const res = await fetchImpl(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Telegram setWebhook respondió ${res.status}`);
}
