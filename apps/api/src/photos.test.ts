import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { handleTelegramUpdate } from "./bot/engine.js";
import { createTelegramApi, type TelegramApi } from "./bot/telegram.js";
import { createOrder } from "./services/orders.js";
import { addPhoto, detectImage, getPhoto, listPhotos, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_ORDER } from "./services/photos.js";
import { anonymizeCustomer, exportCustomerData } from "./services/privacy.js";
import { changeStatus } from "./services/orders.js";
import { registerWebhooks } from "./webhooks/routes.js";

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
    await addPhoto(prisma, t.id, o.id, { bytes: b, source: "TELEGRAM" });
    const again = await addPhoto(prisma, t.id, o.id, { bytes: b, source: "TELEGRAM" });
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
    const first = await addPhoto(prisma, b.id, con.id, { bytes: jpeg(), source: "TELEGRAM", caption: "frente" });
    await addPhoto(prisma, b.id, con.id, { bytes: png(), source: "PORTAL" });
    const get = (url: string) => app.inject({ method: "GET", url, headers: { cookie: b.cookie }, remoteAddress: b.remoteAddress });

    const list = await get("/orders");
    const rows = list.json<{ id: string; photoCount: number; coverPhotoId: string | null }[]>();
    expect(rows.find((r) => r.id === con.id)).toMatchObject({ photoCount: 2, coverPhotoId: first.photo.id });
    expect(rows.find((r) => r.id === sin.id)).toMatchObject({ photoCount: 0, coverPhotoId: null });
    expect(list.body).not.toContain('"data"');

    const detail = await get(`/orders/${con.id}`);
    const body = detail.json<{ photos: { id: string; mimeType: string; caption: string | null; source: string }[]; attachments?: unknown }>();
    expect(body.photos.map((p) => [p.mimeType, p.caption, p.source])).toEqual([["image/jpeg", "frente", "TELEGRAM"], ["image/png", null, "PORTAL"]]);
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

describe("bot de Telegram: fotos", () => {
  async function bot(opts: { fail?: boolean; file?: Buffer } = {}) {
    const t = await tenant("bot");
    const chatId = String(9_100_000_000 + Math.floor(Math.random() * 1e6));
    const sent: string[] = [];
    const asked: string[] = [];
    const api: TelegramApi = {
      send: (_c, text) => {
        sent.push(text);
        return Promise.resolve();
      },
      downloadFile: (fileId) => {
        asked.push(fileId);
        return opts.fail ? Promise.reject(new Error("sin red")) : Promise.resolve(opts.file ?? jpeg());
      },
    };
    let uid = 7_000_000 + Math.floor(Math.random() * 1e6);
    const photo = (caption: string | null, size: number | null = 1000, fileId = "FILE1", mediaGroupId: string | null = null) =>
      handleTelegramUpdate({ prisma, api, log: () => undefined }, { updateId: uid++, chatId, text: null, callbackData: null, caption, photo: { fileId, size }, mediaGroupId }, { tenantId: t.id });
    return { ...t, sent, asked, photo, last: () => sent.at(-1)! };
  }

  it("foto con el código en el pie: se guarda de una vez en ese equipo", async () => {
    const c = await bot();
    const o = await c.mk();
    await c.photo("A-00 pantalla rota");
    expect(c.last()).toContain("📷 Foto guardada en A-00");
    expect(c.last()).toContain("(1 foto)");
    const [saved] = await listPhotos(prisma, c.id, o.id);
    expect(saved).toMatchObject({ source: "TELEGRAM", mimeType: "image/jpeg", caption: "pantalla rota" });
  });
  it("código en minúscula y pegado (a0)", async () => {
    const c = await bot();
    const o = await c.mk();
    await c.photo("a0");
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(1);
  });
  it("varias fotos distintas suman", async () => {
    const c = await bot();
    const o = await c.mk();
    await c.photo("A-00");
    await c.photo("A-00");
    expect(c.last()).toContain("(2 fotos)");
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(2);
  });
  it("la misma foto reenviada no se duplica y se le dice a Daniel", async () => {
    const c = await bot({ file: jpeg() });
    const o = await c.mk();
    await c.photo("A-00");
    await c.photo("A-00");
    expect(c.last()).toContain("ya estaba guardada");
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(1);
  });
  it("sin código en el pie: pide el código y no guarda ni descarga", async () => {
    const c = await bot();
    const o = await c.mk();
    await c.photo(null);
    await c.photo("mira esto");
    expect(c.sent).toHaveLength(2);
    expect(c.last()).toContain("código en el pie de foto");
    expect(c.asked).toHaveLength(0);
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(0);
  });
  it("dos códigos en el pie: pide uno solo", async () => {
    const c = await bot();
    await c.mk();
    await c.photo("A-00 y A-01");
    expect(c.last()).toContain("un solo código");
    expect(c.asked).toHaveLength(0);
  });
  it("equipo inexistente", async () => {
    const c = await bot();
    await c.photo("A-77");
    expect(c.last()).toContain("No encuentro el equipo A-77");
    expect(c.asked).toHaveLength(0);
  });
  it("foto de más de 5 MB según Telegram: se rechaza sin descargar", async () => {
    const c = await bot();
    await c.mk();
    await c.photo("A-00", MAX_PHOTO_BYTES + 1);
    expect(c.last()).toContain("pesa demasiado");
    expect(c.asked).toHaveLength(0);
  });
  it("si la descarga falla: avisa y no guarda nada", async () => {
    const c = await bot({ fail: true });
    const o = await c.mk();
    await c.photo("A-00");
    expect(c.last()).toContain("No pude descargar la foto");
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(0);
  });
  it("si el archivo no es una imagen (p. ej. un PDF), avisa y no guarda", async () => {
    const c = await bot({ file: Buffer.from("%PDF-1.4 ......") });
    const o = await c.mk();
    await c.photo("A-00");
    expect(c.last()).toContain("⚠️");
    expect(c.last()).toContain("Formato no permitido");
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(0);
  });
  it("al llegar al tope por equipo avisa", async () => {
    const c = await bot();
    const o = await c.mk();
    for (let i = 0; i < MAX_PHOTOS_PER_ORDER; i++) await addPhoto(prisma, c.id, o.id, { bytes: jpeg(), source: "PORTAL" });
    await c.photo("A-00");
    expect(c.last()).toContain("el máximo");
  });
  it("álbum: la primera trae el código y las demás (sin pie) van al mismo equipo", async () => {
    const c = await bot();
    const [a, b] = [await c.mk(0), await c.mk(1)];
    await c.photo("A-01 caja de repuestos", 1000, "f1", "album-1");
    await c.photo(null, 1000, "f2", "album-1");
    await c.photo(null, 1000, "f3", "album-1");
    expect(c.last()).toContain("📷 Foto guardada en A-01");
    expect(c.last()).toContain("(3 fotos)");
    expect(await prisma.attachment.count({ where: { orderId: b.id } })).toBe(3);
    expect(await prisma.attachment.count({ where: { orderId: a.id } })).toBe(0);
  });
  it("foto suelta sin pie y de un álbum desconocido: pide el código", async () => {
    const c = await bot();
    await c.mk();
    await c.photo(null, 1000, "f1", "album-nunca-visto");
    expect(c.last()).toContain("código en el pie de foto");
    expect(c.asked).toHaveLength(0);
  });
  it("el id de álbum de otro negocio no sirve para colar fotos", async () => {
    const [x, y] = [await bot(), await bot()];
    const ox = await x.mk();
    const oy = await y.mk();
    await x.photo("A-00", 1000, "f1", "album-compartido");
    await y.photo(null, 1000, "f2", "album-compartido");
    expect(y.last()).toContain("código en el pie de foto");
    expect(await prisma.attachment.count({ where: { orderId: oy.id } })).toBe(0);
    expect(await prisma.attachment.count({ where: { orderId: ox.id } })).toBe(1);
  });
  it("una foto no toca lo que estaba pendiente de confirmar", async () => {
    const c = await bot();
    const o = await c.mk();
    const say = (text: string) => handleTelegramUpdate({ prisma, api: { send: () => Promise.resolve(), downloadFile: () => Promise.resolve(jpeg()) }, log: () => undefined }, { updateId: Math.floor(Math.random() * 1e9), chatId: "x", text, callbackData: null }, { tenantId: c.id });
    await say("A-00 cotización 100000");
    await c.photo("A-00");
    expect(await prisma.botPending.count({ where: { tenantId: c.id } })).toBe(1);
    expect(await prisma.attachment.count({ where: { orderId: o.id } })).toBe(1);
  });
});

describe("webhook de Telegram con fotos", () => {
  const SECRET = "tg_" + "k".repeat(40);
  // Con la hora como base y no al azar: los negocios de corridas anteriores siguen en la base, y un chat repetido
  // haría que el webhook encuentre el negocio equivocado (#27).
  const CHAT = String(Date.now() * 10 + 2);
  let tenantId: string;
  let orderId: string;
  const downloaded: string[] = [];
  // Los update_id vistos quedan en InboundEvent para siempre: un número al azar puede repetir el de una corrida
  // anterior y el webhook lo descarta como reenvío (la foto no se guarda). Con la hora como base no se repiten (#27).
  let uid = Date.now() * 1000 + 900;
  let wh: FastifyInstance;
  afterAll(() => wh.close());
  const post = (message: Record<string, unknown>) =>
    wh.inject({ method: "POST", url: "/webhooks/telegram", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET }, payload: JSON.stringify({ update_id: ++uid, message: { chat: { id: Number(CHAT) }, ...message } }) });

  beforeAll(async () => {
    const t = await prisma.tenant.create({ data: { name: `foto-wh-${suffix}`, telegramChatIds: [CHAT] } });
    tenantId = t.id;
    orderId = (await createOrder(prisma, { tenantId, customer: { fullName: "Cliente Hook Apellido", phone: "3013001999" }, device: { type: "Nevera", fault: "No enfría" } })).id;
    const api: TelegramApi = {
      send: () => Promise.resolve(),
      downloadFile: (id) => {
        downloaded.push(id);
        return Promise.resolve(png());
      },
    };
    wh = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
    await registerWebhooks(wh, prisma, { telegramSecret: SECRET }, { telegram: (m, ctx) => handleTelegramUpdate({ prisma, api, log: () => undefined }, m, ctx) });
  });

  it("toma la foto de mayor tamaño de las que manda Telegram", async () => {
    const r = await post({ caption: "A-00", photo: [{ file_id: "chica", file_size: 100 }, { file_id: "mediana", file_size: 900 }, { file_id: "grande", file_size: 5000 }] });
    expect(r.statusCode).toBe(200);
    expect(downloaded.at(-1)).toBe("grande");
    expect(await prisma.attachment.count({ where: { orderId } })).toBe(1);
  });
  it("una imagen enviada como archivo (document image/*) también se guarda", async () => {
    await post({ caption: "A-00", document: { file_id: "doc1", mime_type: "image/png", file_size: 4000 } });
    expect(downloaded.at(-1)).toBe("doc1");
    expect(await prisma.attachment.count({ where: { orderId } })).toBe(2);
  });
  it("las fotos de un álbum conservan su media_group_id", async () => {
    // Otro equipo: el tope por equipo es 3 y el A-00 ya tiene 2 de las pruebas anteriores.
    const other = await createOrder(prisma, { tenantId, customer: { fullName: "Cliente Álbum Apellido", phone: "3013001998" }, device: { type: "Nevera", fault: "No enfría" } });
    await post({ caption: other.code, media_group_id: "g-77", photo: [{ file_id: "p1", file_size: 100 }] });
    await post({ media_group_id: "g-77", photo: [{ file_id: "p2", file_size: 100 }] });
    expect(await prisma.attachment.count({ where: { orderId: other.id, groupId: "g-77" } })).toBe(2);
  });
  it("un documento que no es imagen se ignora", async () => {
    const before = downloaded.length;
    const photos = await prisma.attachment.count({ where: { orderId } });
    await post({ caption: "A-00", document: { file_id: "pdf1", mime_type: "application/pdf" } });
    expect(downloaded).toHaveLength(before);
    expect(await prisma.attachment.count({ where: { orderId } })).toBe(photos);
  });
  it("chat no autorizado: no se descarga nada", async () => {
    const before = downloaded.length;
    const r = await wh.inject({
      method: "POST",
      url: "/webhooks/telegram",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET },
      payload: JSON.stringify({ update_id: ++uid, message: { chat: { id: 1234 }, caption: "A-00", photo: [{ file_id: "x" }] } }),
    });
    expect(r.statusCode).toBe(200);
    expect(downloaded).toHaveLength(before);
  });
});

describe("cliente de la Bot API: downloadFile", () => {
  const TOKEN = "123456789:AAH" + "x".repeat(32);
  const make = (opts: { path?: string; size?: number; body?: Buffer; getFileStatus?: number; fileStatus?: number }) => {
    const urls: string[] = [];
    const impl = ((url: string) => {
      urls.push(url);
      if (url.endsWith("/getFile")) return Promise.resolve(new Response(JSON.stringify({ result: { file_path: opts.path ?? "photos/file_1.jpg", file_size: opts.size } }), { status: opts.getFileStatus ?? 200 }));
      return Promise.resolve(new Response(new Uint8Array(opts.body ?? jpeg()), { status: opts.fileStatus ?? 200 }));
    }) as unknown as typeof fetch;
    return { urls, api: createTelegramApi(TOKEN, impl) };
  };
  it("pide getFile y luego descarga la ruta devuelta", async () => {
    const body = jpeg(300);
    const f = make({ body });
    const got = await f.api.downloadFile("abc", 1_000_000);
    expect(got.equals(body)).toBe(true);
    expect(f.urls[1]).toBe(`https://api.telegram.org/file/bot${TOKEN}/photos/file_1.jpg`);
  });
  it("rechaza si Telegram dice que pesa más del máximo (sin descargarlo)", async () => {
    const f = make({ size: 9_000_000 });
    await expect(f.api.downloadFile("abc", 5_000_000)).rejects.toThrow("demasiado grande");
    expect(f.urls).toHaveLength(1);
  });
  it("rechaza si lo descargado pesa más del máximo aunque Telegram no lo haya dicho", async () => {
    await expect(make({ body: Buffer.alloc(2000) }).api.downloadFile("abc", 1000)).rejects.toThrow("demasiado grande");
  });
  it("ruta sospechosa (../ o URL) no se sigue", async () => {
    await expect(make({ path: "https://evil.example/x" }).api.downloadFile("abc", 1000)).rejects.toThrow("ruta");
  });
  it.each([[{ getFileStatus: 500 }], [{ fileStatus: 404 }]])("errores HTTP no muestran el token: %j", async (o) => {
    const err = await make(o).api.downloadFile("abc", 1_000_000).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toContain(TOKEN);
  });
});
