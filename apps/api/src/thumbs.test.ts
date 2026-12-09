import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { addPhoto } from "./services/photos.js";
import { MAX_STORED_SIDE, THUMB_SIDE } from "./services/images.js";
import { anonymizeCustomer } from "./services/privacy.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let app: FastifyInstance;
let ip = 0;

/** Una foto real (con detalle, para que no comprima a nada) del tamaño pedido. */
async function realPhoto(width: number, height: number, format: "jpeg" | "png" | "webp" = "jpeg") {
  // Un degradado con textura suave: pesa lo que pesa una foto real (cientos de KB a pocos MB), no el ruido puro.
  const noise = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      noise[i] = (x * 255) / width + ((x * y) >> 7 & 15);
      noise[i + 1] = (y * 255) / height + ((x ^ y) & 7);
      noise[i + 2] = ((x + y) * 255) / (width + height);
    }
  return sharp(noise, { raw: { width, height, channels: 3 } })[format]({ quality: 90 }).toBuffer();
}

async function login(label: string) {
  const t = await prisma.tenant.create({ data: { name: `thumb-${label}-${suffix}` } });
  const user = `thumb_${label}_${suffix}`;
  await prisma.user.create({ data: { username: user, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
  const remoteAddress = `10.4.${++ip}.1`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: user, password: "clave-segura-123" }, remoteAddress });
  const order = () => createOrder(prisma, { tenantId: t.id, customer: { fullName: `Cliente Miniatura${label} Apellido`, phone: `3023${String(++ip).padStart(6, "0")}` }, device: { type: "Lavadora", brand: "LG", fault: "x" } });
  return { id: t.id, order, headers: { cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}` }, remoteAddress };
}
type Session = Awaited<ReturnType<typeof login>>;
const get = (b: Session, url: string, extra: Record<string, string> = {}) => app.inject({ method: "GET", url, headers: { ...b.headers, ...extra }, remoteAddress: b.remoteAddress });

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "t".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("miniaturas de fotos", () => {
  it("guarda una miniatura de ~320 px que pesa una fracción de la foto", async () => {
    const b = await login("basica");
    const o = await b.order();
    const original = await realPhoto(1200, 900);
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: original, source: "PORTAL" });
    const full = await get(b, `/photos/${photo.id}`);
    const thumb = await get(b, `/photos/${photo.id}?size=thumb`);
    expect(thumb.statusCode).toBe(200);
    expect(thumb.headers["content-type"]).toBe("image/jpeg");
    expect(thumb.headers["content-security-policy"]).toContain("default-src 'none'");
    const meta = await sharp(thumb.rawPayload).metadata();
    expect(Math.max(meta.width, meta.height)).toBe(THUMB_SIDE);
    expect(thumb.rawPayload.length).toBeLessThan(full.rawPayload.length / 5);
    expect(Buffer.from(full.rawPayload).equals(original)).toBe(true); // 1200 px: no se toca
  });

  it("la miniatura respeta ETag/304 y no comparte el de la foto completa", async () => {
    const b = await login("etag");
    const o = await b.order();
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: await realPhoto(800, 600), source: "PORTAL" });
    const t1 = await get(b, `/photos/${photo.id}?size=thumb`);
    const etag = t1.headers.etag as string;
    expect(etag).toMatch(/^"[0-9a-f]{64}-t"$/);
    expect((await get(b, `/photos/${photo.id}`)).headers.etag).not.toBe(etag);
    expect((await get(b, `/photos/${photo.id}?size=thumb`, { "if-none-match": etag })).statusCode).toBe(304);
    expect((await app.inject({ method: "GET", url: `/photos/${photo.id}?size=thumb`, remoteAddress: `10.3.${++ip}.1` })).statusCode).toBe(401);
  });

  it("una foto enorme se reduce a 1600 px al guardarla, sin ubicación, y un reenvío igual no se duplica", async () => {
    const b = await login("grande");
    const o = await b.order();
    const huge = await realPhoto(3600, 2400);
    const first = await addPhoto(prisma, b.id, o.id, { bytes: huge, source: "TELEGRAM" });
    expect(first.photo.mimeType).toBe("image/jpeg");
    expect(first.photo.sizeBytes).toBeLessThan(huge.length);
    const stored = await get(b, `/photos/${first.photo.id}`);
    const meta = await sharp(stored.rawPayload).metadata();
    expect(Math.max(meta.width, meta.height)).toBe(MAX_STORED_SIDE);
    expect(meta.exif).toBeUndefined();
    const again = await addPhoto(prisma, b.id, o.id, { bytes: huge, source: "TELEGRAM" });
    expect(again.duplicate).toBe(true);
  });

  it("una foto girada por EXIF queda derecha", async () => {
    const b = await login("exif");
    const o = await b.order();
    const rotated = await sharp(await realPhoto(2400, 1800)).withMetadata({ orientation: 6 }).toBuffer(); // 2400×1800 «de lado»: se ve 1800×2400
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: rotated, source: "PORTAL" });
    const meta = await sharp((await get(b, `/photos/${photo.id}`)).rawPayload).metadata();
    expect(meta.height).toBeGreaterThan(meta.width);
  });

  it("una imagen que no se puede leer se guarda igual y su miniatura cae a la foto completa", async () => {
    const b = await login("rota");
    const o = await b.order();
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: fake, source: "PORTAL" });
    const row = await prisma.attachment.findUniqueOrThrow({ where: { id: photo.id }, select: { thumb: true } });
    expect(row.thumb).toBeNull();
    const t = await get(b, `/photos/${photo.id}?size=thumb`);
    expect(t.statusCode).toBe(200);
    expect(Buffer.from(t.rawPayload).equals(fake)).toBe(true);
  });

  it("las fotos guardadas antes de las miniaturas la generan al pedirla (y quedan guardadas)", async () => {
    const b = await login("vieja");
    const o = await b.order();
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: await realPhoto(900, 900), source: "PORTAL" });
    await prisma.attachment.update({ where: { id: photo.id }, data: { thumb: null } }); // como las de antes de esta versión
    const t = await get(b, `/photos/${photo.id}?size=thumb`);
    expect(t.statusCode).toBe(200);
    expect(Math.max(...Object.values(await sharp(t.rawPayload).metadata()).filter((v): v is number => typeof v === "number").slice(1, 3))).toBeLessThanOrEqual(THUMB_SIDE);
    expect((await prisma.attachment.findUniqueOrThrow({ where: { id: photo.id }, select: { thumb: true } })).thumb).not.toBeNull();
  });

  it("una bomba de píxeles (diminuta en bytes, enorme en píxeles) no se decodifica ni tumba el servicio", async () => {
    const b = await login("bomba");
    const o = await b.order();
    const bomb = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: "#fff" } }).png({ compressionLevel: 9 }).toBuffer(); // 81 MP > 50 MP
    expect(bomb.length).toBeLessThan(5 * 1024 * 1024);
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: bomb, source: "PORTAL" });
    expect((await prisma.attachment.findUniqueOrThrow({ where: { id: photo.id }, select: { thumb: true } })).thumb).toBeNull();
    expect((await get(b, `/photos/${photo.id}?size=thumb`)).statusCode).toBe(200);
  });

  it("aislamiento: otro negocio no obtiene la miniatura; borrar la foto o anonimizar al cliente la borra", async () => {
    const [a, other] = [await login("dueno"), await login("ajeno")];
    const o = await a.order();
    const { photo } = await addPhoto(prisma, a.id, o.id, { bytes: await realPhoto(700, 500), source: "PORTAL" });
    expect((await get(other, `/photos/${photo.id}?size=thumb`)).statusCode).toBe(404);
    expect((await get(a, `/photos/${photo.id}?size=nada`)).statusCode).toBe(400);

    const o2 = await a.order();
    const p2 = await addPhoto(prisma, a.id, o2.id, { bytes: await realPhoto(700, 500, "png"), source: "PORTAL" });
    expect((await get(a, `/photos/${p2.photo.id}?size=thumb`)).statusCode).toBe(200);
    const del = await app.inject({ method: "DELETE", url: `/photos/${p2.photo.id}`, headers: a.headers, remoteAddress: a.remoteAddress });
    expect(del.statusCode).toBe(204);
    expect((await get(a, `/photos/${p2.photo.id}?size=thumb`)).statusCode).toBe(404);

    await changeStatus(prisma, o.id, "RETURN_READY"); // el cliente solo se anonimiza sin equipos abiertos
    await changeStatus(prisma, o.id, "DELIVERED");
    const customer = await prisma.order.findUniqueOrThrow({ where: { id: o.id }, select: { customerId: true } });
    await anonymizeCustomer(prisma, a.id, customer.customerId);
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(0); // la fila incluye la miniatura
    expect((await get(a, `/photos/${photo.id}?size=thumb`)).statusCode).toBe(404);
  });

  it("una lista con muchas fotos solo descarga miniaturas livianas", async () => {
    const b = await login("lista");
    let thumbs = 0;
    let fulls = 0;
    for (let i = 0; i < 5; i++) {
      const o = await b.order();
      const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: await realPhoto(1500, 1000), source: "PORTAL" });
      thumbs += (await get(b, `/photos/${photo.id}?size=thumb`)).rawPayload.length;
      fulls += (await get(b, `/photos/${photo.id}`)).rawPayload.length;
    }
    expect(thumbs).toBeLessThan(fulls / 10);
    expect(thumbs / 5).toBeLessThan(40 * 1024); // unas decenas de KB, no megas
  });
});
