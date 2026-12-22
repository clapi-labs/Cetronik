import { createHash } from "node:crypto";
import type { Message, Prisma, PrismaClient } from "@prisma/client";
import { DomainError, NotFoundError } from "../errors.js";
import type { WhatsAppMediaApi } from "../webhooks/whatsappMedia.js";
import { MAX_MEDIA_ATTEMPTS, recordMessage, type MessageKind } from "./conversations.js";
import { detectImage, makeThumb, shrinkIfLarge, stripMetadata, toJpeg } from "./images.js";
import { webmToOgg } from "./voice.js";

/** Archivos de los chats: los que mandan los clientes y los que manda el taller. Se guardan en la base, como las fotos de los equipos. */

/** Tope de WhatsApp para videos y audios; aquí vale para todo, así ningún archivo llena la base. */
export const MAX_FILE_BYTES = 16 * 1024 * 1024;
/** Tope de WhatsApp para una foto ya lista para enviar. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Tope de WhatsApp para el texto que acompaña un archivo. */
export const MAX_CAPTION = 1024;

const UNKNOWN = "application/octet-stream";
const OFFICE: Record<string, string> = {
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const OLD_OFFICE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

/** Qué es un archivo, por sus bytes (la extensión solo distingue entre los de Office). Null si no es de los que WhatsApp recibe. */
export function detectFile(b: Buffer, name = ""): { kind: "image" | "video" | "audio" | "document"; mimeType: string } | null {
  const image = detectImage(b);
  if (image) return { kind: "image", mimeType: image };
  const ascii = (from: number, to: number) => b.toString("latin1", from, to);
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (brand === "M4A " || brand === "M4B ") return { kind: "audio", mimeType: "audio/mp4" };
    if (brand.startsWith("3g")) return { kind: "video", mimeType: "video/3gpp" };
    // Fotos HEIC y videos .mov del iPhone: WhatsApp no los recibe así.
    if (brand === "qt  " || /^(hei|hev|mif|msf|avi)/.test(brand)) return null;
    return { kind: "video", mimeType: "video/mp4" };
  }
  if (ascii(0, 4) === "OggS") return ascii(0, 80).includes("OpusHead") ? { kind: "audio", mimeType: "audio/ogg" } : null;
  if (ascii(0, 5) === "#!AMR") return { kind: "audio", mimeType: "audio/amr" };
  if (ascii(0, 3) === "ID3" || (b[0] === 0xff && [0xfb, 0xfa, 0xf3, 0xf2].includes(b[1] ?? 0))) return { kind: "audio", mimeType: "audio/mpeg" };
  if (b[0] === 0xff && (b[1] === 0xf1 || b[1] === 0xf9)) return { kind: "audio", mimeType: "audio/aac" };
  if (ascii(0, 5) === "%PDF-") return { kind: "document", mimeType: "application/pdf" };
  const ext = /\.([a-z]{3,4})$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  const office = OFFICE[ext];
  if (office && b.subarray(0, 4).equals(ext.length === 3 ? OLD_OFFICE : ZIP)) return { kind: "document", mimeType: office };
  if (ext === "txt" && b.length > 0 && !b.includes(0)) return { kind: "document", mimeType: "text/plain" };
  return null;
}

/** El nombre del archivo sin rutas, caracteres de control ni los que invierten el texto (disfrazan la extensión). */
export const cleanFileName = (name: string | null | undefined): string | null =>
  name
    ?.replace(/^.*[\\/]/, "")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(-120) || null;

type MediaData = Omit<Prisma.MessageMediaUncheckedCreateInput, "messageId">;
const plain = (mimeType: string, bytes: Buffer): MediaData => ({
  mimeType,
  sizeBytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  data: new Uint8Array(bytes),
});

/** Una foto con las mismas reglas que las de los equipos: reducida, sin metadatos (ubicación) y con miniatura. Null si no se puede leer. */
export async function photoData(bytes: Buffer): Promise<MediaData | null> {
  const mimeType = detectImage(bytes);
  if (!mimeType) return null;
  const smaller = await shrinkIfLarge(bytes);
  const stored = smaller ?? (await stripMetadata(bytes)) ?? bytes;
  const thumb = await makeThumb(stored);
  return thumb && { ...plain(smaller ? "image/jpeg" : mimeType, stored), thumb: new Uint8Array(thumb) };
}

// ---------- Lo que mandan los clientes ----------

/** Cuánto se espera antes de cada intento de bajar un archivo, en minutos desde que llegó. Meta los borra a los pocos días. */
const RETRY_MINUTES = [0, 1, 5, 30, 360].slice(0, MAX_MEDIA_ATTEMPTS);

/** Baja de Meta los archivos que faltan. Se llama al llegar un mensaje y cada minuto: si Meta o la red fallan, se reintenta. */
export async function fetchPendingMedia(
  prisma: PrismaClient,
  media: WhatsAppMediaApi,
  opts: { messageId?: string; now?: Date; log?: (m: string) => void } = {},
): Promise<number> {
  const now = opts.now ?? new Date();
  const pending = await prisma.message.findMany({
    where: {
      ...(opts.messageId ? { id: opts.messageId } : {}),
      mediaRef: { not: null },
      media: null,
      OR: RETRY_MINUTES.map((min, n) => ({ mediaAttempts: n, createdAt: { lte: new Date(now.getTime() - min * 60_000) } })),
    },
    select: { id: true, kind: true, mediaRef: true, mediaAttempts: true, fileName: true },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  let saved = 0;
  for (const m of pending) {
    // Quien logra contar el intento es quien lo baja: dos procesos a la vez no lo bajan dos veces.
    const { count } = await prisma.message.updateMany({ where: { id: m.id, mediaAttempts: m.mediaAttempts }, data: { mediaAttempts: { increment: 1 } } });
    if (!count) continue;
    try {
      const bytes = await media.download(m.mediaRef!, MAX_FILE_BYTES);
      const photo = m.kind === "image" ? await photoData(bytes) : null;
      // Lo que no se reconoce se guarda sin tipo: el portal solo deja descargarlo, nunca lo abre.
      await prisma.messageMedia.create({ data: { messageId: m.id, ...(photo ?? plain(detectFile(bytes, m.fileName ?? "")?.mimeType ?? UNKNOWN, bytes)) } });
      saved++;
    } catch (e) {
      opts.log?.(`No se pudo bajar un archivo de WhatsApp (intento ${m.mediaAttempts + 1} de ${MAX_MEDIA_ATTEMPTS}): ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return saved;
}

// ---------- Lo que manda el taller ----------

export interface AgentFile {
  bytes: Buffer;
  fileName?: string | null;
  caption?: string;
  /** Grabada con el micrófono desde el chat. */
  voice?: boolean;
  replyToId?: string;
  sentById?: string;
}

function voiceNote(bytes: Buffer): MediaData {
  try {
    const audio = bytes.subarray(0, 4).equals(WEBM) ? webmToOgg(bytes) : bytes;
    const mime = detectFile(audio)?.mimeType;
    if (mime === "audio/ogg") return plain(mime, audio);
    // El iPhone graba en MP4: es audio aunque el envoltorio sea el mismo de un video.
    if (mime === "audio/mp4" || mime === "video/mp4") return plain("audio/mp4", audio);
  } catch {
    // Una grabación dañada se responde igual que una de un tipo desconocido.
  }
  throw new DomainError("No se pudo leer la grabación. Graba la nota de voz otra vez.");
}

async function prepareOutgoing(input: AgentFile): Promise<{ kind: MessageKind; data: MediaData }> {
  const { bytes } = input;
  if (!bytes.length) throw new DomainError("El archivo está vacío");
  if (bytes.length > MAX_FILE_BYTES) throw new DomainError(`El archivo pesa demasiado (máximo ${MAX_FILE_BYTES / 1024 / 1024} MB)`);
  if (input.voice) return { kind: "voice", data: voiceNote(bytes) };
  const found = detectFile(bytes, input.fileName ?? "");
  if (!found) throw new DomainError("WhatsApp no recibe ese tipo de archivo. Sirven fotos (JPG, PNG), videos MP4, audios, PDF, Word, Excel, PowerPoint y texto.");
  if (found.kind !== "image") return { kind: found.kind, data: plain(found.mimeType, bytes) };
  const readable = found.mimeType === "image/webp" ? await toJpeg(bytes) : bytes; // WhatsApp no recibe fotos WebP
  const data = readable && (await photoData(readable));
  if (!data) throw new DomainError("No se pudo leer la foto. Prueba con otra.");
  if (data.sizeBytes > MAX_IMAGE_BYTES) throw new DomainError("La foto pesa demasiado (máximo 5 MB)");
  return { kind: "image", data };
}

/**
 * Archivo que manda una persona del taller desde Chats, con un texto opcional (`body`, vacío si no lleva). Queda en cola
 * como cualquier mensaje del taller: sale en cuanto el proveedor de WhatsApp esté conectado.
 */
export async function sendAgentFile(prisma: PrismaClient, tenantId: string, conversationId: string, input: AgentFile): Promise<Message> {
  const body = input.caption?.trim() ?? "";
  if (body.length > MAX_CAPTION) throw new DomainError(`El texto de un archivo puede tener máximo ${MAX_CAPTION} letras`);
  const c = await prisma.conversation.findFirst({ where: { id: conversationId, tenantId } });
  if (!c) throw new NotFoundError("Conversación no encontrada");
  const { kind, data } = await prepareOutgoing(input);
  if (body && (kind === "voice" || kind === "audio")) throw new DomainError("Un audio no lleva texto: manda el texto en otro mensaje");
  const fileName = kind === "document" || kind === "audio" ? cleanFileName(input.fileName) : null;
  return prisma.$transaction(async (tx) => {
    const m = await recordMessage(tx, { tenantId, phone: c.phone, customerId: c.customerId, role: "AGENT", body, kind, fileName, replyToId: input.replyToId, sentById: input.sentById });
    await tx.messageMedia.create({ data: { messageId: m.id, ...data } });
    return m;
  });
}

/** El archivo de un mensaje, solo si el chat es del negocio de quien lo pide. Sin miniatura se entrega el completo. */
export async function getMessageFile(prisma: PrismaClient, tenantId: string, id: string, size: "thumb" | "full") {
  const where = { id, message: { conversation: { tenantId } } };
  if (size === "thumb") {
    const t = await prisma.messageMedia.findFirst({ where, select: { sha256: true, thumb: true } });
    if (t?.thumb) return { mimeType: "image/jpeg", sha256: `${t.sha256}-t`, data: t.thumb, fileName: null };
  }
  const f = await prisma.messageMedia.findFirst({ where, select: { mimeType: true, sha256: true, data: true, message: { select: { fileName: true } } } });
  if (!f) throw new NotFoundError("Archivo no encontrado");
  return { mimeType: f.mimeType, sha256: f.sha256, data: f.data, fileName: f.message.fileName };
}
