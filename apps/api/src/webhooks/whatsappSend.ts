/** Envío de mensajes con la Cloud API de Meta. La descarga de archivos está en whatsappMedia.ts. */
export type WhatsAppPayload = {
  /** El mensaje al que se responde. */
  context?: { message_id: string };
} & (
  | { type: "text"; text: { body: string } }
  | { type: "template"; template: { name: string; language: { code: string }; components: unknown[] } }
  | { type: "image"; image: { id: string; caption?: string } }
  | { type: "video"; video: { id: string; caption?: string } }
  | { type: "audio"; audio: { id: string } }
  | { type: "document"; document: { id: string; filename: string; caption?: string } }
  | { type: "location"; location: { latitude: number; longitude: number; name?: string; address?: string } }
  | { type: "reaction"; reaction: { message_id: string; emoji: string } }
  | { type: "interactive"; interactive: ButtonMessage }
);

/** Texto (y foto opcional) con botones que el cliente toca en vez de escribir. */
export interface ButtonMessage {
  type: "button";
  header?: { type: "image"; image: { id: string } };
  body: { text: string };
  action: { buttons: { type: "reply"; reply: { id: string; title: string } }[] };
}

export type SendResult =
  | { ok: true; id: string }
  /** `retry`: Meta dijo que no lo recibió y vale la pena volver a intentar. */
  | { ok: false; retry: boolean; error: string };

export interface WhatsAppSendApi {
  send(numberId: string, to: string, payload: WhatsAppPayload): Promise<SendResult>;
  /** Sube un archivo a Meta. El `id` que devuelve es el que se manda en el mensaje. */
  upload(numberId: string, file: { data: Uint8Array; mimeType: string; fileName: string }): Promise<SendResult>;
}

const GRAPH = "https://graph.facebook.com/v23.0";

export function createWhatsAppSendApi(token: string, fetchImpl: typeof fetch = fetch): WhatsAppSendApi {
  const call = async (numberId: string, path: "messages" | "media", body: string | FormData): Promise<SendResult> => {
    if (!/^\d{1,32}$/.test(numberId)) return { ok: false, retry: false, error: "El id del número del negocio no es válido" };
    try {
      const res = await fetchImpl(`${GRAPH}/${numberId}/${path}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, ...(typeof body === "string" ? { "content-type": "application/json" } : {}) },
        body,
        signal: AbortSignal.timeout(path === "media" ? 60_000 : 15_000),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; messages?: { id?: string }[]; error?: { code?: number; message?: string } };
      const id = path === "media" ? json.id : json.messages?.[0]?.id;
      if (res.ok && id) return { ok: true, id };
      // 401: token vencido; se arregla en el servidor y el mensaje sale después.
      const retry = res.status === 401 || res.status === 429 || res.status >= 500;
      return { ok: false, retry, error: `${res.status} ${json.error?.code ?? ""} ${json.error?.message ?? ""}`.trim() };
    } catch (e) {
      // Sin respuesta no se sabe si Meta recibió un mensaje: no se reintenta, para no mandarlo dos veces. Subir un archivo sí se repite.
      return { ok: false, retry: path === "media", error: e instanceof Error ? e.message : String(e) };
    }
  };
  return {
    send: (numberId, to, payload) => call(numberId, "messages", JSON.stringify({ messaging_product: "whatsapp", to: to.replace(/^\+/, ""), ...payload })),
    upload(numberId, file) {
      const form = new FormData();
      form.set("messaging_product", "whatsapp");
      form.set("type", file.mimeType);
      form.set("file", new Blob([new Uint8Array(file.data)], { type: file.mimeType }), file.fileName);
      return call(numberId, "media", form);
    },
  };
}
