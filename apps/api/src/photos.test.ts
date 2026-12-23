import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { createOrder } from "./services/orders.js";
import { detectImage } from "./services/images.js";
import { addPhoto, getPhoto, listPhotos, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_ORDER } from "./services/photos.js";
import { anonymizeCustomer, exportCustomerData } from "./services/privacy.js";
import { changeStatus } from "./services/orders.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let app: FastifyInstance;
let ip = 0;

// Fotos de mentira con la firma real de cada formato y relleno aleatorio (cada una es distinta).
const jpeg = (n = 200) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(n)]);
const png = (n = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(n)]);
const webp = (n = 200) => Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBP"), randomBytes(n)]);

async function tenant(label: string) {
  const t = await prisma.tenant.create({ data: { name: `foto-${label}-${suffix}` } });
  const mk = (i = 0) =>
    createOrder(prisma, { tenantId: t.id, customer: { fullName: `Cliente Foto${"abc"[i]} Apellido`, phone: `301300${1000 + i}` }, device: { type: "Lavadora", brand: "LG", fault: "No enciende" } });
  return { id: t.id, mk };
}

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "p".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("detectImage: formato por los bytes", () => {
  it.each([
    ["jpeg", jpeg(), "image/jpeg"],
    ["png", png(), "image/png"],
    ["webp", webp(), "image/webp"],
    ["gif", Buffer.from("GIF89a....."), null],
    ["pdf", Buffer.from("%PDF-1.4 ........"), null],
    ["html", Buffer.from("<html><script>alert(1)</script></html>"), null],
    ["svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), null],
    ["vacío", Buffer.alloc(0), null],
    ["RIFF que no es webp (wav)", Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WAVE"), randomBytes(20)]), null],
  ])("%s", (_n, bytes, expected) => expect(detectImage(bytes)).toBe(expected));
});

describe("servicio de fotos", () => {
  it("las fotos viejas que llegaron por Telegram se siguen listando y abriendo, y cuentan para el tope", async () => {
    const t = await tenant("telegram");
    const o = await t.mk();
    const data = png();
    const old = await prisma.attachment.create({ data: { orderId: o.id, mimeType: "image/png", sizeBytes: data.length, sha256: "vieja", data, source: "TELEGRAM" } });
    expect(await listPhotos(prisma, t.id, o.id)).toMatchObject([{ id: old.id, source: "TELEGRAM" }]);
    expect(Buffer.from((await getPhoto(prisma, t.id, old.id)).data).equals(data)).toBe(true);
    expect((await addPhoto(prisma, t.id, o.id, { bytes: png(), source: "PORTAL" })).total).toBe(2);
  });

  it("guarda los bytes tal cual y los devuelve idénticos", async () => {
    const t = await tenant("bytes");
    const o = await t.mk();
    const original = png(50_000);
    const { photo, total } = await addPhoto(prisma, t.id, o.id, { bytes: original, source: "PORTAL", caption: "  pantalla   rota " });
    expect(total).toBe(1);
    expect(photo).toMatchObject({ mimeType: "image/png", sizeBytes: original.length, caption: "pantalla rota", source: "PORTAL" });
    expect("data" in photo).toBe(false);
    const back = await getPhoto(prisma, t.id, photo.id);
    expect(Buffer.from(back.data).equals(original)).toBe(true);
  });
  it("la misma foto dos veces no se duplica", async () => {
    const t = await tenant("dup");
    const o = await t.mk();
    const b = jpeg();
    await addPhoto(prisma, t.id, o.id, { bytes: b, source: "PORTAL" });
    const again = await addPhoto(prisma, t.id, o.id, { bytes: b, source: "PORTAL" });
    expect(again).toMatchObject({ duplicate: true, total: 1 });
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(1);
  });
  it("la misma foto sí puede estar en dos equipos distintos", async () => {
    const t = await tenant("two");
    const [a, b] = [await t.mk(0), await t.mk(1)];
    const bytes = jpeg();
    await addPhoto(prisma, t.id, a.id, { bytes, source: "PORTAL" });
    expect((await addPhoto(prisma, t.id, b.id, { bytes, source: "PORTAL" })).duplicate).toBe(false);
  });
  it.each([
    ["vacía", Buffer.alloc(0), "vacía"],
    ["no es imagen", Buffer.from("hola esto no es una foto"), "Formato no permitido"],
    ["HTML disfrazado", Buffer.from("<script>alert(1)</script>"), "Formato no permitido"],
    ["demasiado grande", Buffer.concat([jpeg(), Buffer.alloc(MAX_PHOTO_BYTES)]), "pesa demasiado"],
  ])("rechaza: %s", async (_n, bytes, msg) => {
    const t = await tenant("bad");
    const o = await t.mk();
    await expect(addPhoto(prisma, t.id, o.id, { bytes, source: "PORTAL" })).rejects.toThrow(msg);
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(0);
  });
  it(`tope de ${MAX_PHOTOS_PER_ORDER} fotos por equipo, incluso con subidas simultáneas`, async () => {
    const t = await tenant("cap");
    const o = await t.mk();
    for (let i = 0; i < MAX_PHOTOS_PER_ORDER - 2; i++) await addPhoto(prisma, t.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    // quedan 2 cupos y llegan 6 a la vez: solo 2 entran
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => addPhoto(prisma, t.id, o.id, { bytes: jpeg(), source: "PORTAL" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(MAX_PHOTOS_PER_ORDER);
  });
  it("otro negocio no puede agregar, listar ni leer fotos ajenas", async () => {
    const [a, b] = [await tenant("iso-a"), await tenant("iso-b")];
    const o = await a.mk();
    const { photo } = await addPhoto(prisma, a.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    await expect(addPhoto(prisma, b.id, o.id, { bytes: jpeg(), source: "PORTAL" })).rejects.toThrow("no encontrada");
    await expect(getPhoto(prisma, b.id, photo.id)).rejects.toThrow("no encontrada");
    expect(await listPhotos(prisma, b.id, o.id)).toEqual([]);
    expect(await listPhotos(prisma, a.id, o.id)).toHaveLength(1);
  });
  it("las fotos se borran al suprimir los datos del cliente, y la exportación solo las cuenta", async () => {
    const t = await tenant("priv");
    const o = await t.mk();
    await addPhoto(prisma, t.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    await addPhoto(prisma, t.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    const exported = await exportCustomerData(prisma, t.id, o.customerId);
    expect(exported.orders[0]!.photos).toBe(2);
    expect(JSON.stringify(exported)).not.toContain("data");
    await changeStatus(prisma, o.id, "RETURN_READY", { note: "x", returnReason: "x" });
    await changeStatus(prisma, o.id, "DELIVERED", { note: "x" });
    await anonymizeCustomer(prisma, t.id, o.customerId);
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(0);
  });
});

describe("API del portal", () => {
  async function login(label: string) {
    const t = await tenant(label);
    const user = `${label}_${suffix}_${++ip}`;
    await prisma.user.create({ data: { username: user, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
    const remoteAddress = `10.7.${++ip}.1`;
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: user, password: "clave-segura-123" }, remoteAddress });
    return { ...t, cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}`, remoteAddress };
  }
  const up = (b: { cookie: string; remoteAddress: string }, orderId: string, bytes: Buffer, caption?: string) =>
    app.inject({ method: "POST", url: `/orders/${orderId}/photos`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress, payload: { imageBase64: bytes.toString("base64"), caption } });

  it("subir → listar → ver (mismos bytes, tipo correcto) → borrar", async () => {
    const b = await login("api");
    const o = await b.mk();
    const bytes = webp(3000);
    const created = await up(b, o.id, bytes, "serial");
    expect(created.statusCode).toBe(201);
    const meta = created.json<{ id: string; mimeType: string; data?: unknown }>();
    expect(meta.mimeType).toBe("image/webp");
    expect(meta.data).toBeUndefined();

    const list = await app.inject({ method: "GET", url: `/orders/${o.id}/photos`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    expect(list.json<unknown[]>()).toHaveLength(1);
    expect(list.body).not.toContain("data");

    const img = await app.inject({ method: "GET", url: `/photos/${meta.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    expect(img.statusCode).toBe(200);
    expect(img.headers["content-type"]).toBe("image/webp");
    expect(img.headers["x-content-type-options"]).toBe("nosniff");
    expect(img.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(Buffer.from(img.rawPayload).equals(bytes)).toBe(true);

    expect((await up(b, o.id, bytes)).statusCode).toBe(200); // repetida: no se duplica
    const del = await app.inject({ method: "DELETE", url: `/photos/${meta.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    expect(del.statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: `/photos/${meta.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress })).statusCode).toBe(404);
  });
  it("la lista de equipos trae la miniatura y el conteo, y el detalle trae las fotos, sin bytes", async () => {
    const b = await login("list");
    const [con, sin] = [await b.mk(0), await b.mk(1)];
    const first = await addPhoto(prisma, b.id, con.id, { bytes: jpeg(), source: "PORTAL", caption: "frente" });
    await addPhoto(prisma, b.id, con.id, { bytes: png(), source: "PORTAL" });
    const get = (url: string) => app.inject({ method: "GET", url, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });

    const list = await get("/orders");
    const rows = list.json<{ id: string; photoCount: number; coverPhotoId: string | null }[]>();
    expect(rows.find((r) => r.id === con.id)).toMatchObject({ photoCount: 2, coverPhotoId: first.photo.id });
    expect(rows.find((r) => r.id === sin.id)).toMatchObject({ photoCount: 0, coverPhotoId: null });
    expect(list.body).not.toContain('"data"');

    const detail = await get(`/orders/${con.id}`);
    const body = detail.json<{ photos: { id: string; mimeType: string; caption: string | null; source: string }[]; attachments?: unknown }>();
    expect(body.photos.map((p) => [p.mimeType, p.caption, p.source])).toEqual([["image/jpeg", "frente", "PORTAL"], ["image/png", null, "PORTAL"]]);
    expect(body.attachments).toBeUndefined();
    expect(detail.body).not.toContain('"data"');
    expect((await get(`/orders/${sin.id}`)).json<{ photos: unknown[] }>().photos).toEqual([]);
  });
  it("la foto se guarda en el navegador pero se revalida siempre (ETag): borrada o sin sesión ya no se ve", async () => {
    const b = await login("cache");
    const o = await b.mk();
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    const img = await app.inject({ method: "GET", url: `/photos/${photo.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    expect(img.headers["cache-control"]).toBe("private, no-cache");
    const etag = img.headers.etag as string;
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
    const same = await app.inject({ method: "GET", url: `/photos/${photo.id}`, headers: { cookie: b.cookie, "if-none-match": etag }, remoteAddress: b.remoteAddress });
    expect(same.statusCode).toBe(304);
    expect(same.body).toBe("");
    const stranger = await app.inject({ method: "GET", url: `/photos/${photo.id}`, headers: { "if-none-match": etag }, remoteAddress: `10.5.${++ip}.1` });
    expect(stranger.statusCode).toBe(401); // sin sesión no hay 304 que valga
    await app.inject({ method: "DELETE", url: `/photos/${photo.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    const gone = await app.inject({ method: "GET", url: `/photos/${photo.id}`, headers: { cookie: b.cookie, "if-none-match": etag }, remoteAddress: b.remoteAddress });
    expect(gone.statusCode).toBe(404);
    const orders = await app.inject({ method: "GET", url: "/orders", headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    expect(orders.headers["cache-control"]).toBe("no-store");
    const missing = await app.inject({ method: "GET", url: "/photos/no-existe", headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });
    expect(missing.statusCode).toBe(404);
    expect(missing.headers["cache-control"]).toBe("no-store");
  });
  it("sin sesión: 401 en todo", async () => {
    const b = await login("noauth");
    const o = await b.mk();
    const { photo } = await addPhoto(prisma, b.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    for (const [method, url] of [["GET", `/orders/${o.id}/photos`], ["GET", `/photos/${photo.id}`], ["DELETE", `/photos/${photo.id}`], ["POST", `/orders/${o.id}/photos`]] as const) {
      const r = await app.inject({ method, url, remoteAddress: `10.5.${++ip}.1`, payload: method === "POST" ? { imageBase64: "AAAA" } : undefined });
      expect(r.statusCode, `${method} ${url}`).toBe(401);
    }
  });
  it("otro negocio recibe 404 al ver o borrar la foto", async () => {
    const [a, b] = [await login("cross-a"), await login("cross-b")];
    const o = await a.mk();
    const { photo } = await addPhoto(prisma, a.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    expect((await app.inject({ method: "GET", url: `/photos/${photo.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/photos/${photo.id}`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress })).statusCode).toBe(404);
    expect((await up(b, o.id, jpeg())).statusCode).toBe(404);
    expect(await prisma.attachment.count({ where: { id: photo.id } })).toBe(1);
  });
  it.each([
    ["no es imagen", () => Buffer.from("texto cualquiera").toString("base64")],
    ["data URL con SVG", () => "data:image/svg+xml;base64," + Buffer.from("<svg onload=alert(1)/>").toString("base64")],
  ])("rechaza con 400: %s", async (_n, make) => {
    const b = await login("rej");
    const o = await b.mk();
    const r = await app.inject({ method: "POST", url: `/orders/${o.id}/photos`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress, payload: { imageBase64: make() } });
    expect(r.statusCode).toBe(400);
  });
  it("acepta una foto con prefijo data URL y rechaza una de más de 5 MB", async () => {
    const b = await login("big");
    const o = await b.mk();
    const ok = await app.inject({ method: "POST", url: `/orders/${o.id}/photos`, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress, payload: { imageBase64: `data:image/jpeg;base64,${jpeg().toString("base64")}` } });
    expect(ok.statusCode).toBe(201);
    const big = Buffer.concat([jpeg(), Buffer.alloc(MAX_PHOTO_BYTES)]);
    expect((await up(b, o.id, big)).statusCode).toBe(400);
  });
});
