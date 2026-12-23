import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { receiveWhatsApp, receiveWhatsAppStatus } from "./services/inbound.js";
import { detectFile, fetchPendingMedia, getMessageFile, sendAgentFile } from "./services/messageMedia.js";
import { getThread, listConversations, reactToMessage, sendAgentMessage, updateConversation } from "./services/conversations.js";
import { addPhoto, deletePhoto } from "./services/photos.js";
import { createOrder } from "./services/orders.js";
import { answerQuote, readQuoteAnswer, sendQuote } from "./services/quotes.js";
import { quoteAnswerReason } from "./services/orders.js";
import { dispatchDueReminders } from "./services/reminders.js";
import { registerWebhooks } from "./webhooks/routes.js";
import { signWhatsAppBody } from "./webhooks/verify.js";
import { createWhatsAppMediaApi } from "./webhooks/whatsappMedia.js";

/** Un cliente escribe por WhatsApp: todo queda en Chats y el sistema no le contesta nada. De punta a punta, con la firma de Meta. */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const SECRET = "meta-app-secret-" + suffix;
const NUMBER_ID = `in-${suffix}`;
let app: FastifyInstance;
let tenantId: string;
let n = 0;
/** Lo que «Meta» entrega al pedir cada archivo; lo que no esté aquí falla, como un archivo vencido. */
const files = new Map<string, Buffer>();
const media = {
  download: (id: string) => (files.has(id) ? Promise.resolve(files.get(id)!) : Promise.reject(new Error("vencido"))),
};
const picture = (format: "jpeg" | "png" | "webp", side = 600) => sharp({ create: { width: side, height: side, channels: 3, background: "#c33" } }).toFormat(format).toBuffer();

const send = (from: string, message: Record<string, unknown>, id = `wamid.${suffix}.${++n}`) => {
  const raw = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: NUMBER_ID }, messages: [{ id, from, timestamp: "1767225600", ...message }] } }] }],
  });
  return app.inject({ method: "POST", url: "/webhooks/whatsapp", headers: { "content-type": "application/json", "x-hub-signature-256": signWhatsAppBody(raw, SECRET) }, payload: raw });
};
const text = (body: string) => ({ type: "text", text: { body } });
const chat = (phone: string) =>
  prisma.conversation.findUniqueOrThrow({ where: { tenantId_phone: { tenantId, phone } }, include: { messages: { orderBy: { createdAt: "asc" } }, customer: true } });
const outgoing = (phone: string) => prisma.message.count({ where: { conversation: { tenantId, phone }, direction: "OUT" } });
const order = (phone: string, fullName = "Ana Ruiz") => createOrder(prisma, { tenantId, customer: { fullName, phone }, device: { type: "Licuadora", fault: "No enciende" } });

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `in-${suffix}`, whatsappNumberId: NUMBER_ID } })).id;
  app = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
  await registerWebhooks(app, prisma, { whatsappAppSecret: SECRET, whatsappVerifyToken: "v".repeat(40) }, {
    // Aquí sí se espera la descarga, para poder comprobarla.
    whatsappMessage: async (m, ctx) => void (await (await receiveWhatsApp(prisma, m, ctx, { media })).download),
    whatsappStatus: (st, ctx) => receiveWhatsAppStatus(prisma, st, ctx),
  });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("un cliente escribe por WhatsApp", () => {
  it("un «Aprobar» a un precio viejo no aprueba el nuevo; repetido se anota una vez y «Ya pagó» cubre el abono pendiente", async () => {
    const phone = "3003330001";
    const o = await createOrder(prisma, { tenantId, customer: { fullName: "Rosa Paz", phone }, device: { type: "Licuadora", fault: "x" }, deposit: { amount: 20000, paid: false } });
    await sendQuote(prisma, o.id, { laborCost: 50000, partsCost: 0 });
    const old = await prisma.message.findFirstOrThrow({ where: { orderId: o.id, template: { startsWith: "quote" } }, orderBy: { createdAt: "desc" } });
    await prisma.message.update({ where: { id: old.id }, data: { externalId: `wamid.${suffix}.old`, createdAt: new Date(Date.now() - 60_000) } });
    await sendQuote(prisma, o.id, { laborCost: 90000, partsCost: 0 });
    const latest = () => prisma.quote.findFirstOrThrow({ where: { orderId: o.id }, orderBy: { version: "desc" } });
    await send(`57${phone}`, { ...text("Aprobar"), context: { id: `wamid.${suffix}.old` } });
    expect((await latest()).status).toBe("SENT");

    await send(`57${phone}`, text("Aprobar"));
    await send(`57${phone}`, text("Aprobado"));
    expect((await latest()).status).toBe("APPROVED");
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "NOTE" } })).toBe(1);

    await answerQuote(prisma, o.id, { kind: "APPROVE", paid: true });
    expect(await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ depositAmount: null, finalPrice: 90000, payNow: true });
    expect(await prisma.payment.findMany({ where: { orderId: o.id } })).toMatchObject([{ amount: 90000 }]);
  });

  it("solo una respuesta clara cuenta como aprobar o rechazar", () => {
    for (const t of ["Aprobar", " aprobado, pago al recoger", "Apruebo 👍"]) expect(readQuoteAnswer(t), t).toBe("APPROVED");
    for (const t of ["RECHAZAR", "no apruebo"]) expect(readQuoteAnswer(t), t).toBe("REJECTED");
    for (const t of ["¿Aprobar?", "no lo quiero aprobar todavía", "aprobaron mi crédito?", "hola"]) expect(readQuoteAnswer(t), t).toBeNull();
  });

  it("con un equipo en el taller: queda en su chat, pide ayuda y no se le contesta nada", async () => {
    const o = await order("3001110001");
    const before = await outgoing("+573001110001");
    expect((await send("573001110001", text("Buenas, ¿cómo va mi licuadora?"))).statusCode).toBe(200);
    const c = await chat("+573001110001");
    expect(c).toMatchObject({ needsHelp: true, botPaused: true, escalationReason: "El cliente escribió", lastRole: "CUSTOMER" });
    expect(c.customer?.fullName).toBe("Ana Ruiz");
    expect(c.messages.at(-1)).toMatchObject({ direction: "IN", role: "CUSTOMER", status: "RECEIVED", body: "Buenas, ¿cómo va mi licuadora?", orderId: o.id });
    expect(await outgoing("+573001110001")).toBe(before);
  });

  it.each([
    ["Aprobar", text("Aprobar")],
    ["Rechazar", text("Rechazar")],
    ["Rechazar", { type: "button", button: { text: "Rechazar", payload: "x" } }],
    ["Aprobar", { type: "interactive", interactive: { button_reply: { id: "x", title: "Aprobar" } } }],
  ])("responder «%s» a la cotización queda anotado y avisa, sin mover el equipo ni mandar nada", async (said, message) => {
    const phone = `30022200${String(++n).padStart(2, "0")}`;
    const o = await order(phone);
    await sendQuote(prisma, o.id, { laborCost: 80000, partsCost: 0 });
    const before = await outgoing(`+57${phone}`);
    await send(`57${phone}`, message);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: "QUOTE_SENT", finalPrice: null });
    const c = await chat(`+57${phone}`);
    expect(c.messages.at(-1)!.body).toBe(said);
    const status = said === "Aprobar" ? "APPROVED" : "REJECTED";
    expect(c.escalationReason).toBe(quoteAnswerReason(status, o.code));
    expect((await prisma.quote.findFirstOrThrow({ where: { orderId: o.id } })).status).toBe(status);
    const listed = async () => (await listConversations(prisma, tenantId)).find((x) => x.phone === `+57${phone}`)!;
    expect((await listed()).quoteAnswer).toEqual({ status, orderId: o.id, code: o.code });
    expect(await outgoing(`+57${phone}`)).toBe(before);
    // Un recordatorio que venza mientras tanto queda retenido: no le llega.
    await prisma.reminder.updateMany({ where: { orderId: o.id }, data: { dueAt: new Date("2026-01-01T00:00:00Z") } });
    await dispatchDueReminders(prisma, new Date("2027-01-13T15:00:00Z"), { tenantId });
    // Ya respondió: no se le recuerda que responda.
    expect((await chat(`+57${phone}`)).messages.filter((m) => m.template === "quote_reminder")).toEqual([]);
    // Al pasar de etapa se quita el color y el chat deja de pedir ayuda por la cotización.
    if (status === "APPROVED") {
      await answerQuote(prisma, o.id, { kind: "APPROVE", paid: true });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: "IN_REPAIR", finalPrice: 80000, payNow: true });
      expect(await prisma.payment.findMany({ where: { orderId: o.id } })).toMatchObject([{ amount: 80000 }]);
    } else await answerQuote(prisma, o.id, { kind: "REJECT" });
    expect(await listed()).toMatchObject({ quoteAnswer: null, needsHelp: false });
  });

  it("un número desconocido (también de otro país o un fijo) aparece en Chats, sin respuesta", async () => {
    for (const from of ["573009990001", "34600123456", "576012345678"]) {
      await send(from, text("Hola, ¿arreglan neveras?"));
      const c = await chat(`+${from}`);
      expect(c).toMatchObject({ needsHelp: true, customerId: null, escalationReason: "Escribió alguien que no tiene equipos registrados" });
      expect(c.messages.map((m) => m.direction)).toEqual(["IN"]);
    }
  });

  it("ubicaciones, contactos y lo que no se puede mostrar quedan escritos en el chat", async () => {
    const from = "573009990002";
    for (const m of [
      { type: "location", location: { latitude: 4.6, longitude: -74.08, name: "Mi casa", address: "Calle 1 # 2-3" } },
      { type: "contacts", contacts: [{ name: { formatted_name: "Pedro" }, phones: [{ phone: "+57 300 111 2233" }] }] },
      { type: "reaction", reaction: { message_id: "desconocido", emoji: "👍" } },
      { type: "unsupported" },
    ]) await send(from, m);
    expect((await chat(`+${from}`)).messages.map((m) => m.body)).toEqual([
      "📍 Ubicación\nMi casa\nCalle 1 # 2-3\nhttps://www.google.com/maps?q=4.6,-74.08",
      "👤 Pedro: +57 300 111 2233",
      "[Reaccionó con 👍]",
      "[Envió un mensaje que no se puede mostrar aquí]",
    ]);
    expect(await outgoing(`+${from}`)).toBe(0);
  });

  it("el reintento de Meta no lo duplica, y con dos equipos no se adivina de cuál habla", async () => {
    await order("3001110003");
    await order("3001110003");
    await send("573001110003", text("¿Ya está?"), `wamid.${suffix}.rep`);
    await send("573001110003", text("¿Ya está?"), `wamid.${suffix}.rep`);
    const received = (await chat("+573001110003")).messages.filter((m) => m.direction === "IN");
    expect(received).toHaveLength(1);
    expect(received[0]!.orderId).toBeNull();
  });
});

/** Medio segundo grabado como lo hace Chrome: Opus dentro de WebM, con tamaños sin declarar. */
const WEBM = Buffer.from("GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////EU2bdKtNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHNTbuMU6uEElTDZ1OsggE/7AEAAAAAAABoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmpyrXsYMPQkBNgI1MYXZmNjMuMTYuMTAwV0GNTGF2ZjYzLjE2LjEwMBZUrmvtrgEAAAAAAABk14EBc8WIl5MbpiTeZsqcgQAitZyDdW5kiIEAhoZBX09QVVNWqoNjLqBWu4QExLQAg4ECI+ODhAExLQDhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2fZc3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2My4xNi4xMDBzc7NjwItjxYiXkxumJN5mymfIokWjh0VOQ09ERVJEh5VMYXZjNjMuMjQuMTAwIGxpYm9wdXMfQ7Z1QoHngQCjm4EAAIAIguI0RUVYmrfgiUNkSggw4yMgEAlOzqOZgQAVgAijQR5+wPen8+BNO6Er9ZuRrzd3HqOWgQApgAidX68UppR4CUDkpCI7v3uLoKOWgQA9gAidX7B3MqpcS+1OaTH/3V314KOSgQBRgAidX7B3MqpeUpMiOZoMo5OBAGWACJ1fsHcvR3q1Ue22DDdwo5eBAHmACJ1fsHcyqla+uSK5xhehfEirSKOYgQCNgAidB0Wj2/0/jtgj6vWKdZEnCHyAo5SBAKGACJyQK+NOWnhNAwTjaDIgVKOXgQC1gAickCvjTlp6/J53DmgPS/Z/nRyjloEAyYAInJd44IdWfMWVro6MMaxB/yCjloEA3YAInJAr405aeB5rMLT5+S6pWpCjmIEA8YAInJAr405aegVQdQkOyb6aoexzZKOWgQEFgAickCtYcM5pDPAibAZLeNyH2KOWgQEZgAickCthmn42Al+9zD4LHGFa1KOZgQEtgAicl3jgh1Z9J065oTSoFtKtFtLEEKOXgQFBgAickCtYcq5o1B6NOwB4puUORgyjloEBVYAInJAr405aeuSkfXCepPeC+sCjmYEBaYAInJArWHDOaQzweiqRhv8SRUwsUQejk4EBfYAInJAr405aevsJHmXHyoijk4EBkYAInJd44IdWfSdPJN6o4AijlYEBpYAInJArWHKuaNQehrT+oRFC7KOSgQG5gAicl3jgh1Z9I9+AOwkwo5mBAc2ACJ3QCPcY6RGQ7f25jcJD+T9noitAo5aBAeGACJ1frvwCMxg2xTn9JqmK92DAoKChlIEB9QAIBibqwjevBKpbl730vUKwm4EHdaKEAM3+YA==", "base64");
const PDF = Buffer.from("%PDF-1.4\n%fin");

describe("archivos en el chat", () => {
  it("lo que manda el cliente se guarda y se ve; lo que no se reconoce solo se puede descargar", async () => {
    const from = "573009990010";
    files.set("foto", await picture("jpeg", 2400));
    files.set("pdf", PDF);
    files.set("falsa", Buffer.from("<html>esto no es una foto</html>"));
    await send(from, { type: "image", image: { id: "foto", caption: "Se le cayó esta pieza" } });
    await send(from, { type: "document", document: { id: "foto", mime_type: "image/jpeg", filename: "a.jpg" } });
    await send(from, { type: "document", document: { id: "pdf", mime_type: "application/pdf", filename: "../factura\u202e.pdf" } });
    await send(from, { type: "audio", audio: { id: "pdf", voice: true } });
    await send(from, { type: "image", image: { id: "falsa" } });
    const c = await chat(`+${from}`);
    const { messages } = await getThread(prisma, tenantId, c.id);
    expect(messages.map((m) => [m.kind, m.text, m.fileName, m.media?.mimeType])).toEqual([
      ["image", "Se le cayó esta pieza", null, "image/jpeg"],
      ["image", "", "a.jpg", "image/jpeg"],
      ["document", "", "factura.pdf", "application/pdf"],
      ["voice", "", null, "application/pdf"],
      ["image", "", null, "application/octet-stream"],
    ]);
    expect(c.lastText).toBe("📷 Foto");
    expect(c.unread).toBe(5);
    const side = async (size: "full" | "thumb") => (await sharp(Buffer.from((await getMessageFile(prisma, tenantId, messages[0]!.media!.id, size)).data)).metadata()).width;
    expect([await side("full"), await side("thumb")]).toEqual([1600, 320]);
    expect(await outgoing(`+${from}`)).toBe(0);
  });

  it("si Meta falla, el mensaje queda y el archivo se reintenta; tras varios intentos se dice que no se pudo", async () => {
    const from = "573009990014";
    await send(from, { type: "image", image: { id: "tarde" } });
    const c = await chat(`+${from}`);
    const messageId = c.messages[0]!.id;
    const minutes = (n: number) => new Date(Date.now() + n * 60_000);
    const last = async () => (await getThread(prisma, tenantId, c.id)).messages[0]!;
    expect(await last()).toMatchObject({ kind: "image", media: null, mediaFailed: false });
    // Todavía no toca el segundo intento.
    await fetchPendingMedia(prisma, media, { messageId });
    expect((await chat(`+${from}`)).messages[0]!.mediaAttempts).toBe(1);
    for (const at of [2, 6, 31]) await fetchPendingMedia(prisma, media, { messageId, now: minutes(at) });
    files.set("tarde", await picture("png"));
    // Dos procesos a la vez: solo uno la guarda.
    const both = await Promise.all([1, 2].map(() => fetchPendingMedia(prisma, media, { messageId, now: minutes(400) })));
    expect(both.sort()).toEqual([0, 1]);
    expect((await last()).media).toMatchObject({ mimeType: "image/png" });

    await send(from, { type: "image", image: { id: "nunca" } });
    const lost = (await chat(`+${from}`)).messages.at(-1)!.id;
    for (const at of [2, 6, 31, 400, 500]) await fetchPendingMedia(prisma, media, { messageId: lost, now: minutes(at) });
    expect((await getThread(prisma, tenantId, c.id)).messages.at(-1)).toMatchObject({ media: null, mediaFailed: true });
  });

  it("el taller manda fotos, documentos y notas de voz: quedan en cola y el chat queda atendido", async () => {
    const from = "573009990011";
    await send(from, text("¿Me muestran cómo quedó?"));
    const { id } = await chat(`+${from}`);
    await sendAgentFile(prisma, tenantId, id, { bytes: await picture("webp"), caption: "  Así quedó  " });
    await sendAgentFile(prisma, tenantId, id, { bytes: PDF, fileName: "C:\\fotos\\garantía.pdf" });
    await sendAgentFile(prisma, tenantId, id, { bytes: WEBM, voice: true });
    const c = await chat(`+${from}`);
    expect(c).toMatchObject({ needsHelp: false, unread: 0, lastRole: "AGENT", lastText: "🎤 Nota de voz" });
    expect(c.messages.slice(1).map((m) => [m.role, m.direction, m.status, m.kind, m.body, m.fileName])).toEqual([
      ["AGENT", "OUT", "QUEUED", "image", "Así quedó", null],
      ["AGENT", "OUT", "QUEUED", "document", "", "garantía.pdf"],
      ["AGENT", "OUT", "QUEUED", "voice", "", null],
    ]);
    const { messages, openUntil } = await getThread(prisma, tenantId, id);
    expect(openUntil!.getTime()).toBeGreaterThan(Date.now() + 23 * 3_600_000);
    // WhatsApp no recibe WebP ni WebM: se guardan ya convertidos.
    expect(messages.slice(1).map((m) => m.media!.mimeType)).toEqual(["image/jpeg", "application/pdf", "audio/ogg"]);
    const ogg = Buffer.from((await getMessageFile(prisma, tenantId, messages[3]!.media!.id, "full")).data);
    // La última página dice cuánto dura: medio segundo largo, a 48.000 muestras por segundo.
    const end = ogg.lastIndexOf("OggS");
    expect(ogg[end + 5]).toBe(4);
    expect(Number(ogg.readBigUInt64LE(end + 6)) / 48_000).toBeCloseTo(0.52, 1);
  });

  it("rechaza lo que WhatsApp no recibe, sin dejar mensajes a medias, y no deja ver ni escribir en otro negocio", async () => {
    const from = "573009990012";
    files.set("propia", await picture("jpeg"));
    await send(from, { type: "image", image: { id: "propia" } });
    const c = await chat(`+${from}`);
    const ok = await picture("jpeg");
    const other = (await prisma.tenant.create({ data: { name: `in2-${suffix}` } })).id;
    const attempt = (input: Parameters<typeof sendAgentFile>[3], t = tenantId) => sendAgentFile(prisma, t, c.id, input);
    await expect(attempt({ bytes: Buffer.from("MZ programa"), fileName: "virus.exe" })).rejects.toThrow(/no recibe ese tipo/);
    await expect(attempt({ bytes: Buffer.from("MZ programa"), fileName: "hoja.xlsx" })).rejects.toThrow(/no recibe ese tipo/);
    await expect(attempt({ bytes: ok.subarray(0, 60) })).rejects.toThrow(/No se pudo leer la foto/);
    await expect(attempt({ bytes: Buffer.alloc(16 * 1024 * 1024 + 1) })).rejects.toThrow(/máximo 16 MB/);
    await expect(attempt({ bytes: ok, caption: "x".repeat(1025) })).rejects.toThrow(/máximo 1024/);
    await expect(attempt({ bytes: WEBM.subarray(0, 40), voice: true })).rejects.toThrow(/otra vez/);
    await expect(attempt({ bytes: WEBM, voice: true, caption: "hola" })).rejects.toThrow(/no lleva texto/);
    await expect(attempt({ bytes: ok }, other)).rejects.toThrow(/no encontrada/i);
    const fileId = (await getThread(prisma, tenantId, c.id)).messages[0]!.media!.id;
    for (const size of ["thumb", "full"] as const) await expect(getMessageFile(prisma, other, fileId, size)).rejects.toThrow(/no encontrado/i);
    expect(await outgoing(`+${from}`)).toBe(0);
  });

  it("reconoce los archivos por dentro, no por el nombre", () => {
    const ftyp = (brand: string) => Buffer.from(`\0\0\0\u0018ftyp${brand}\0\0\0\0`, "latin1");
    expect(detectFile(ftyp("isom"))).toEqual({ kind: "video", mimeType: "video/mp4" });
    expect(detectFile(ftyp("M4A "))).toEqual({ kind: "audio", mimeType: "audio/mp4" });
    expect(detectFile(ftyp("qt  "), "video.mp4")).toBeNull();
    expect(detectFile(ftyp("heic"), "foto.jpg")).toBeNull();
    expect(detectFile(Buffer.from("ID3 audio"))).toEqual({ kind: "audio", mimeType: "audio/mpeg" });
    expect(detectFile(Buffer.from("PK\u0003\u0004zip"), "lista.xlsx")?.kind).toBe("document");
    expect(detectFile(Buffer.from("PK\u0003\u0004zip"), "lista.zip")).toBeNull();
    expect(detectFile(Buffer.from("hola"), "nota.txt")).toEqual({ kind: "document", mimeType: "text/plain" });
    expect(detectFile(Buffer.alloc(0), "nota.txt")).toBeNull();
  });

  it("al borrar los mensajes de un cliente se borran sus archivos", async () => {
    const from = "573009990013";
    files.set("borrar", await picture("jpeg"));
    await send(from, { type: "image", image: { id: "borrar" } });
    const messageId = (await chat(`+${from}`)).messages[0]!.id;
    expect(await prisma.messageMedia.count({ where: { messageId } })).toBe(1);
    await prisma.message.delete({ where: { id: messageId } });
    expect(await prisma.messageMedia.count({ where: { messageId } })).toBe(0);
  });
});

describe("conversar como en WhatsApp", () => {
  it("responder a un mensaje, de los dos lados, y reaccionar", async () => {
    const from = "573009990020";
    await send(from, text("¿Tienen repuesto?"), `wamid.${suffix}.q1`);
    const c = await chat(`+${from}`);
    const question = c.messages[0]!.id;
    const answer = await sendAgentMessage(prisma, tenantId, c.id, "Sí", undefined, question);
    await prisma.message.update({ where: { id: answer.id }, data: { externalId: `wamid.${suffix}.a1`, status: "SENT" } });
    await send(from, { ...text("Listo, háganle"), context: { id: `wamid.${suffix}.a1` } });
    await send(from, { type: "reaction", reaction: { message_id: `wamid.${suffix}.a1`, emoji: "👍" } });
    await reactToMessage(prisma, tenantId, question, "❤️");
    const { messages } = await getThread(prisma, tenantId, c.id);
    expect(messages.map((m) => [m.text, m.replyTo?.text ?? null, m.reactionIn, m.reactionOut, m.canReact])).toEqual([
      ["¿Tienen repuesto?", null, null, "❤️", true],
      ["Sí", "¿Tienen repuesto?", "👍", null, false],
      ["Listo, háganle", "Sí", null, null, true],
    ]);
    expect((await listConversations(prisma, tenantId)).find((x) => x.id === c.id)).toMatchObject({ lastText: "Reaccionó con 👍", unread: 2 });
    await send(from, { type: "reaction", reaction: { message_id: `wamid.${suffix}.a1`, emoji: "" } });
    await reactToMessage(prisma, tenantId, question, "");
    const after = (await getThread(prisma, tenantId, c.id)).messages;
    expect([after[1]!.reactionIn, after[0]!.reactionOut]).toEqual([null, null]);

    await expect(reactToMessage(prisma, tenantId, question, "hola")).rejects.toThrow(/un solo emoji/);
    await expect(reactToMessage(prisma, tenantId, answer.id, "👍")).rejects.toThrow(/no encontrado/i);
    await expect(reactToMessage(prisma, "otro", question, "👍")).rejects.toThrow(/no encontrado/i);
    // No se puede citar un mensaje de otro chat.
    await send("573009990021", text("Hola"));
    const foreign = (await chat("+573009990021")).messages[0]!.id;
    await expect(sendAgentMessage(prisma, tenantId, c.id, "x", undefined, foreign)).rejects.toThrow(/ya no está/);
  });

  it("los no leídos se cuentan, se quitan al abrir y se pueden volver a poner", async () => {
    const from = "573009990022";
    await send(from, text("uno"));
    await send(from, text("dos"));
    const c = await chat(`+${from}`);
    expect(c.unread).toBe(2);
    expect((await updateConversation(prisma, tenantId, c.id, "read")).unread).toBe(0);
    // Leerlo no lo da por respondido.
    expect((await chat(`+${from}`)).needsHelp).toBe(true);
    expect((await updateConversation(prisma, tenantId, c.id, "unread")).unread).toBe(1);
  });

  it("los chulitos avanzan aunque los avisos lleguen en desorden", async () => {
    const from = "573009990023";
    await send(from, text("hola"));
    const c = await chat(`+${from}`);
    const m = await sendAgentMessage(prisma, tenantId, c.id, "Buenas");
    await prisma.message.update({ where: { id: m.id }, data: { externalId: `wamid.${suffix}.st` } });
    const seen: string[] = [];
    for (const status of ["sent", "read", "delivered", "failed", "raro"]) {
      await receiveWhatsAppStatus(prisma, { id: `wamid.${suffix}.st`, status, recipient: from, timestamp: 1 }, { tenantId });
      seen.push((await prisma.message.findUniqueOrThrow({ where: { id: m.id } })).status);
    }
    expect(seen).toEqual(["SENT", "READ", "READ", "READ", "READ"]);
  });
});

describe("fotos del equipo en el aviso de recibido", () => {
  const notice = (orderId: string) => prisma.message.findFirstOrThrow({ where: { orderId, template: { startsWith: "reception" } }, include: { media: true } });
  const size = async (orderId: string) => {
    const { width, height } = await sharp(Buffer.from((await notice(orderId)).media!.data)).metadata();
    return [width, height];
  };

  it("el aviso lleva todas las fotos en una sola imagen, y se actualiza si se borra una", async () => {
    const o = await createOrder(prisma, { tenantId, customer: { fullName: "Ana Ruiz", phone: "3001110030" }, device: { type: "Licuadora", fault: "No enciende" }, photosComing: true });
    // Espera a que suban las fotos.
    expect((await notice(o.id)).scheduledAt.getTime()).toBeGreaterThan(Date.now() + 60_000);
    expect(await notice(o.id)).toMatchObject({ kind: null, media: null });
    const photos = [];
    const sizes = [];
    for (const format of ["jpeg", "png", "webp"] as const) {
      photos.push((await addPhoto(prisma, tenantId, o.id, { bytes: await picture(format), source: "PORTAL" })).photo);
      sizes.push(await size(o.id));
    }
    expect(sizes).toEqual([[600, 600], [1600, 800], [1600, 1600]]);
    expect(await notice(o.id)).toMatchObject({ kind: "image", status: "QUEUED", media: { mimeType: "image/jpeg" } });
    for (const p of photos) await deletePhoto(prisma, tenantId, p.id);
    expect(await notice(o.id)).toMatchObject({ kind: null, media: null });
  });

  it("si el aviso ya salió no se toca, y una foto dañada no impide guardar", async () => {
    const o = await order("3001110031");
    await prisma.message.update({ where: { id: (await notice(o.id)).id }, data: { status: "SENT" } });
    await addPhoto(prisma, tenantId, o.id, { bytes: await picture("jpeg"), source: "PORTAL" });
    expect((await notice(o.id)).media).toBeNull();
    const o2 = await order("3001110032");
    await addPhoto(prisma, tenantId, o2.id, { bytes: (await picture("jpeg")).subarray(0, 80), source: "PORTAL" });
    expect((await notice(o2.id)).media).toBeNull();
  });
});

describe("descarga desde Meta", () => {
  const api = (url: string, size = 3) => {
    const asked: string[] = [];
    const fake = (u: string | URL) => {
      asked.push(String(u));
      return Promise.resolve(asked.length === 1 ? Response.json({ url, file_size: size }) : new Response(new Uint8Array([1, 2, 3])));
    };
    return { asked, media: createWhatsAppMediaApi("token", fake as typeof fetch) };
  };
  it("baja el archivo de Meta", async () => {
    const { media: m } = api("https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1");
    expect([...(await m.download("123", 10))]).toEqual([1, 2, 3]);
  });
  it("no manda el token a otro sitio, ni acepta archivos enormes o ids raros", async () => {
    for (const url of ["https://malo.com/x", "https://fbsbx.com.malo.com/x", "http://lookaside.fbsbx.com/x", "nada"]) {
      const a = api(url);
      await expect(a.media.download("123", 10)).rejects.toThrow(/dirección válida/);
      expect(a.asked).toHaveLength(1);
    }
    await expect(api("https://lookaside.fbsbx.com/x", 11).media.download("123", 10)).rejects.toThrow(/grande/);
    await expect(api("https://lookaside.fbsbx.com/x").media.download("../me", 10)).rejects.toThrow(/no es válido/);
  });
});
