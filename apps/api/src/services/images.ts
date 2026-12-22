import sharp from "sharp";

/**
 * Reducción de fotos en el servidor. La lista de Equipos usa miniaturas de ~320 px (unos pocos KB) en vez de la foto
 * completa, y las fotos enormes (cámaras de 12 MP, fotos sin comprimir) se reducen al guardarlas.
 * Todo es «mejor esfuerzo»: si una imagen no se puede decodificar, se conserva tal cual y la miniatura cae a la foto original.
 */

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

/** Formato por la firma del archivo. Lo que declare el cliente (extensión, content-type) no cuenta: se puede falsificar. */
export function detectImage(b: Buffer): ImageMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export const THUMB_SIDE = 320;
/** Lado largo máximo de lo que se guarda: igual al que ya usa el portal antes de subir. */
export const MAX_STORED_SIDE = 1600;
/** Tope de píxeles al decodificar: una imagen pequeña en bytes pero gigante en píxeles (bomba de descompresión) se rechaza. */
const MAX_INPUT_PIXELS = 50_000_000;

sharp.cache(false); // no retener imágenes en memoria entre peticiones
sharp.concurrency(2);

const open = (bytes: Buffer) => sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" });

/** Miniatura JPEG (orientación EXIF aplicada, sin metadatos), o null si la imagen no se puede leer. */
export async function makeThumb(bytes: Buffer): Promise<Buffer | null> {
  try {
    return await open(bytes).rotate().resize({ width: THUMB_SIDE, height: THUMB_SIDE, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
  } catch {
    return null;
  }
}

/**
 * Si la foto es más grande que MAX_STORED_SIDE por su lado largo, la devuelve reducida (JPEG, sin metadatos como la
 * ubicación). Si no hace falta, o si no se puede leer, o si no queda más liviana, devuelve null y se guarda la original.
 */
export async function shrinkIfLarge(bytes: Buffer): Promise<Buffer | null> {
  try {
    const meta = await open(bytes).metadata();
    const w = meta.autoOrient?.width ?? meta.width ?? 0;
    const h = meta.autoOrient?.height ?? meta.height ?? 0;
    if (Math.max(w, h) <= MAX_STORED_SIDE) return null;
    const out = await open(bytes).rotate().resize({ width: MAX_STORED_SIDE, height: MAX_STORED_SIDE, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    return out.length < bytes.length ? out : null;
  } catch {
    return null;
  }
}

/** La imagen en JPEG (WhatsApp no recibe fotos WebP), o null si no se puede leer. */
export async function toJpeg(bytes: Buffer): Promise<Buffer | null> {
  try {
    return await open(bytes).rotate().flatten({ background: "#ffffff" }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
  } catch {
    return null;
  }
}

/**
 * Una foto pequeña no se reduce, pero si trae metadatos (ubicación, modelo del celular) se
 * vuelve a escribir sin ellos, en su mismo formato y con la orientación ya aplicada. Null si no trae o no se puede leer.
 */
export async function stripMetadata(bytes: Buffer): Promise<Buffer | null> {
  try {
    const meta = await open(bytes).metadata();
    if (!meta.exif && !meta.xmp && !meta.iptc && !meta.comments?.length) return null;
    const image = open(bytes).rotate();
    if (meta.format === "png") return await image.png().toBuffer();
    if (meta.format === "webp") return await image.webp({ quality: 90 }).toBuffer();
    return await image.jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  } catch {
    return null;
  }
}
