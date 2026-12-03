/** Cliente mínimo de la Bot API de Telegram (solo lo que usa el bot). Sin dependencias: fetch. */

export interface Button {
  text: string;
  /** Máximo 64 bytes (límite de Telegram). */
  data: string;
}

export interface TelegramApi {
  send(chatId: string, text: string, buttons?: Button[][]): Promise<void>;
  /** Quita el «cargando» del botón pulsado. */
  answerCallback(callbackId: string): Promise<void>;
}

type Fetch = typeof fetch;

export function createTelegramApi(token: string, fetchImpl: Fetch = fetch): TelegramApi {
  const call = async (method: string, body: Record<string, unknown>) => {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Nunca se incluye la URL (lleva el token) ni el cuerpo enviado.
      throw new Error(`Telegram ${method} respondió ${res.status}`);
    }
  };
  return {
    send: (chatId, text, buttons) =>
      call("sendMessage", {
        chat_id: chatId,
        text,
        ...(buttons?.length
          ? { reply_markup: { inline_keyboard: buttons.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) } }
          : {}),
      }),
    answerCallback: (callbackId) => call("answerCallbackQuery", { callback_query_id: callbackId }),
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
    body: JSON.stringify({ url, secret_token: secret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Telegram setWebhook respondió ${res.status}`);
}
