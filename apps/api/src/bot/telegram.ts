/** Cliente mínimo de la Bot API de Telegram (solo lo que usa el bot). Sin dependencias: fetch. Sin botones: el bot solo conversa con texto. */

export interface TelegramApi {
  /** `html: true` solo para el bloque de plantilla (<pre>), que Telegram deja copiar con un toque. */
  send(chatId: string, text: string, opts?: { html?: boolean }): Promise<void>;
  /** Descarga un archivo (foto) por su file_id. Falla si pesa más de `maxBytes`. */
  downloadFile(fileId: string, maxBytes: number): Promise<Buffer>;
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
    async downloadFile(fileId, maxBytes) {
      const info = await fetchImpl(`https://api.telegram.org/bot${token}/getFile`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ file_id: fileId }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!info.ok) throw new Error(`Telegram getFile respondió ${info.status}`);
      const meta = (await info.json()) as { result?: { file_path?: string; file_size?: number } };
      const path = meta.result?.file_path;
      if (!path || !/^[\w./-]+$/.test(path)) throw new Error("Telegram no devolvió la ruta del archivo");
      if ((meta.result?.file_size ?? 0) > maxBytes) throw new Error("El archivo es demasiado grande");
      const file = await fetchImpl(`https://api.telegram.org/file/bot${token}/${path}`, { signal: AbortSignal.timeout(30_000) });
      if (!file.ok) throw new Error(`Telegram file respondió ${file.status}`);
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.length > maxBytes) throw new Error("El archivo es demasiado grande");
      return bytes;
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
