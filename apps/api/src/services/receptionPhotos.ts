import type { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { photoData } from "./messageMedia.js";

/** Los avisos de «recibimos tu equipo» (messages/templates.ts). */
const RECEPTION = ["reception", "reception_agreed", "reception_quote"];
const CELL = 800;
const GAP = 8;

const isReadable = (b: Buffer) => sharp(b).stats().then(() => true, () => false);

/** Las fotos en una sola imagen: una plantilla de WhatsApp lleva una imagen como máximo. Dos van lado a lado; tres, dos arriba y una abajo. */
export async function joinPhotos(photos: Buffer[]): Promise<Buffer> {
  if (photos.length === 1) return sharp(photos[0]).rotate().flatten({ background: "#ffffff" }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  const side = CELL - GAP * 2;
  const cells = await Promise.all(photos.map((p) => sharp(p).rotate().flatten({ background: "#ffffff" }).resize({ width: side, height: side, fit: "contain", background: "#ffffff" }).toBuffer()));
  return sharp({ create: { width: CELL * 2, height: CELL * Math.ceil(photos.length / 2), channels: 3, background: "#ffffff" } })
    .composite(
      cells.map((input, i) => {
        const alone = i === photos.length - 1 && i % 2 === 0;
        return { input, top: Math.floor(i / 2) * CELL + GAP, left: (alone ? CELL / 2 : (i % 2) * CELL) + GAP };
      }),
    )
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/**
 * Pone las fotos del equipo en el aviso de recibido, si todavía no ha salido. Se llama cada vez que se agrega o se borra
 * una foto, así el cliente recibe el aviso con las fotos que tenga el equipo en ese momento. Si ya salió, no se toca.
 */
export async function syncReceptionPhotos(prisma: PrismaClient, orderId: string): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      // De a una por equipo: dos fotos subidas a la vez no dejan una versión vieja.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`aviso:${orderId}`}))`;
      const notice = await tx.message.findFirst({
        where: { orderId, direction: "OUT", template: { in: RECEPTION }, status: { in: ["QUEUED", "HELD"] } },
        select: { id: true },
      });
      if (!notice) return;
      const photos = await tx.attachment.findMany({ where: { orderId }, orderBy: { createdAt: "asc" }, select: { data: true } });
      const readable: Buffer[] = [];
      for (const p of photos) {
        const bytes = Buffer.from(p.data);
        if (await isReadable(bytes)) readable.push(bytes);
      }
      const data = readable.length ? await photoData(await joinPhotos(readable)) : null;
      await tx.messageMedia.deleteMany({ where: { messageId: notice.id } });
      if (data) await tx.messageMedia.create({ data: { messageId: notice.id, ...data } });
      await tx.message.update({ where: { id: notice.id }, data: { kind: data ? "image" : null } });
    },
    { timeout: 20_000 },
  );
}
