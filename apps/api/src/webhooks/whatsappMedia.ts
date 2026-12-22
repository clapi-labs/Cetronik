/** Descarga de archivos que mandan los clientes, con la Cloud API de Meta. Solo lectura: aquí no se envía nada. */
export interface WhatsAppMediaApi {
  /** Descarga un archivo por su id. Falla si pesa más de `maxBytes`. */
  download(mediaId: string, maxBytes: number): Promise<Buffer>;
}

const GRAPH = "https://graph.facebook.com/v23.0";
/** El token solo se manda a dominios de Meta: la dirección del archivo viene en una respuesta y no se usa a ciegas. */
const META_HOST = /(^|\.)(fbsbx\.com|fbcdn\.net|facebook\.com|whatsapp\.net)$/;

export function createWhatsAppMediaApi(token: string, fetchImpl: typeof fetch = fetch): WhatsAppMediaApi {
  const headers = { authorization: `Bearer ${token}` };
  return {
    async download(mediaId, maxBytes) {
      if (!/^[\w.-]{1,200}$/.test(mediaId)) throw new Error("El id del archivo no es válido");
      const info = await fetchImpl(`${GRAPH}/${mediaId}`, { headers, signal: AbortSignal.timeout(8_000) });
      if (!info.ok) throw new Error(`WhatsApp no entregó los datos del archivo (${info.status})`);
      const meta = (await info.json()) as { url?: string; file_size?: number };
      const url = meta.url && URL.canParse(meta.url) ? new URL(meta.url) : null;
      if (!url || url.protocol !== "https:" || !META_HOST.test(url.hostname)) throw new Error("WhatsApp no devolvió una dirección válida del archivo");
      if ((meta.file_size ?? 0) > maxBytes) throw new Error("El archivo es demasiado grande");
      const file = await fetchImpl(url, { headers, redirect: "error", signal: AbortSignal.timeout(60_000) });
      if (!file.ok) throw new Error(`WhatsApp no entregó el archivo (${file.status})`);
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.length > maxBytes) throw new Error("El archivo es demasiado grande");
      return bytes;
    },
  };
}
