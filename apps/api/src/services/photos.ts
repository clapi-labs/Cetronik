import { createHash } from "node:crypto";
import { type Prisma, type PrismaClient } from "@prisma/client";
import { DomainError, NotFoundError } from "../errors.js";
import { makeThumb, shrinkIfLarge, stripMetadata } from "./images.js";

/**
 * Fotos de los equipos, guardadas en la base (bytea). Entran por dos lados —el bot de Telegram y el portal— y
 * pasan por las mismas reglas: formato real (por los bytes), tamaño máximo y tope por equipo.
 */

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS_PER_ORDER = 12;
export type PhotoSource = "TELEGRAM" | "PORTAL";

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

/** Formato por la firma del archivo. Lo que declare el cliente (extensión, content-type) no cuenta: se puede falsificar. */
export function detectImage(b: Buffer): ImageMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Solo metadatos: nunca se trae `data` en listados. */
const META = { id: true, mimeType: true, sizeBytes: true, caption: true, source: true, createdAt: true } satisfies Prisma.AttachmentSelect;
export type PhotoMeta = Prisma.AttachmentGetPayload<{ select: typeof META }>;

export async function addPhoto(
  prisma: PrismaClient,
  tenantId: string,
  orderId: string,
  input: { bytes: Buffer; source: PhotoSource; caption?: string | null; groupId?: string | null; actorId?: string },
): Promise<{ photo: PhotoMeta; duplicate: boolean; total: number }> {
  const order = await prisma.order.findFirst({ where: { id: orderId, tenantId }, select: { id: true } });
  if (!order) throw new NotFoundError("Orden no encontrada");
  const { bytes } = input;
  if (!bytes.length) throw new DomainError("La foto está vacía");
  if (bytes.length > MAX_PHOTO_BYTES) throw new DomainError(`La foto pesa demasiado (máximo ${MAX_PHOTO_BYTES / 1024 / 1024} MB)`);
  const mimeType = detectImage(bytes);
  if (!mimeType) throw new DomainError("Formato no permitido: solo fotos JPG, PNG o WebP");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const caption = input.caption?.replace(/\s+/g, " ").trim().slice(0, 200) || null;
  // Lo pesado (decodificar y reducir) va antes de la transacción, para no tener tomado el candado del equipo mientras tanto.
  // El sha256 es el de lo que se recibió: un reintento con los mismos bytes sigue detectándose como repetido.
  const smaller = await shrinkIfLarge(bytes);
  const stored = smaller ?? (await stripMetadata(bytes)) ?? bytes;
  const storedMime: ImageMime = smaller ? "image/jpeg" : mimeType;
  const thumb = await makeThumb(stored);

  return prisma.$transaction(async (tx) => {
    // Un solo guardado a la vez por equipo: el tope no se puede saltar con dos fotos simultáneas.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${orderId}))`;
    const existing = await tx.attachment.findFirst({ where: { orderId, sha256 }, select: META });
    const count = await tx.attachment.count({ where: { orderId } });
    if (existing) return { photo: existing, duplicate: true, total: count };
    if (count >= MAX_PHOTOS_PER_ORDER) throw new DomainError(`Este equipo ya tiene ${MAX_PHOTOS_PER_ORDER} fotos (el máximo). Borra alguna desde el portal.`);
    const photo = await tx.attachment.create({
      data: { orderId, mimeType: storedMime, sizeBytes: stored.length, sha256, data: new Uint8Array(stored), thumb: thumb ? new Uint8Array(thumb) : null, caption, source: input.source, groupId: input.groupId ?? null },
      select: META,
    });
    await tx.orderEvent.create({ data: { orderId, type: "PHOTO_ADDED", note: `Foto agregada por ${input.source === "TELEGRAM" ? "Telegram" : "el portal"}`, actorId: input.actorId } });
    return { photo, duplicate: false, total: count + 1 };
  });
}

/** El equipo al que ya se guardó una foto de este álbum (del mismo negocio), para las fotos sin pie de foto. */
export async function orderOfAlbum(prisma: PrismaClient, tenantId: string, groupId: string) {
  const a = await prisma.attachment.findFirst({ where: { groupId, order: { tenantId } }, select: { orderId: true } });
  return a?.orderId ?? null;
}

export async function listPhotos(prisma: PrismaClient, tenantId: string, orderId: string): Promise<PhotoMeta[]> {
  return prisma.attachment.findMany({ where: { orderId, order: { tenantId } }, orderBy: { createdAt: "asc" }, select: META });
}

/** La foto con sus bytes, solo si es del negocio de quien la pide. */
export async function getPhoto(prisma: PrismaClient, tenantId: string, id: string) {
  const photo = await prisma.attachment.findFirst({ where: { id, order: { tenantId } }, select: { ...META, sha256: true, data: true } });
  if (!photo) throw new NotFoundError("Foto no encontrada");
  return photo;
}

/**
 * La miniatura de una foto (mismo control de negocio que la foto completa). Las fotos guardadas antes de que existieran
 * las miniaturas la generan la primera vez que se piden. Si la imagen no se puede reducir, se devuelve la foto completa.
 */
export async function getPhotoThumb(prisma: PrismaClient, tenantId: string, id: string) {
  const row = await prisma.attachment.findFirst({ where: { id, order: { tenantId } }, select: { id: true, sha256: true, thumb: true } });
  if (!row) throw new NotFoundError("Foto no encontrada");
  if (row.thumb) return { mimeType: "image/jpeg", sha256: `${row.sha256}-t`, data: row.thumb };
  const full = await getPhoto(prisma, tenantId, id);
  const made = await makeThumb(Buffer.from(full.data));
  if (!made) return { mimeType: full.mimeType, sha256: full.sha256, data: full.data };
  await prisma.attachment.updateMany({ where: { id, thumb: null }, data: { thumb: new Uint8Array(made) } });
  return { mimeType: "image/jpeg", sha256: `${full.sha256}-t`, data: new Uint8Array(made) };
}

export async function deletePhoto(prisma: PrismaClient, tenantId: string, id: string, actorId?: string): Promise<void> {
  const photo = await prisma.attachment.findFirst({ where: { id, order: { tenantId } }, select: { id: true, orderId: true } });
  if (!photo) throw new NotFoundError("Foto no encontrada");
  await prisma.$transaction(async (tx) => {
    // Dos toques a la vez: el segundo no encuentra nada que borrar y no deja otra nota en el historial.
    const { count } = await tx.attachment.deleteMany({ where: { id } });
    if (count === 0) throw new NotFoundError("Foto no encontrada");
    await tx.orderEvent.create({ data: { orderId: photo.orderId, type: "PHOTO_DELETED", note: "Foto borrada desde el portal", actorId } });
  });
}
