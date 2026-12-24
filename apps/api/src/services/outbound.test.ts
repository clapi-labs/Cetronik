import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { createWhatsAppSendApi, type SendResult, type WhatsAppPayload } from "../webhooks/whatsappSend.js";
import { reactToMessage, recordMessage, sendShopLocation } from "./conversations.js";
import { sendAgentFile } from "./messageMedia.js";
import { createOrder } from "./orders.js";
import { dispatchOutbound, MAX_DELAY, templateFor } from "./outbound.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let tenantId: string;

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `out-${suffix}`, whatsappNumberId: `9${Date.now()}` } })).id;
});
afterAll(async () => {
  await prisma.$disconnect();
});

function fakeApi(results: SendResult[] = []) {
  const sent: { to: string; payload: WhatsAppPayload }[] = [];
  return {
    sent,
    uploaded: [] as string[],
    upload(_numberId: string, file: { fileName: string }): Promise<SendResult> {
      this.uploaded.push(file.fileName);
      return Promise.resolve({ ok: true, id: "media.1" });
    },
    send(_numberId: string, to: string, payload: WhatsAppPayload): Promise<SendResult> {
      sent.push({ to, payload });
      return Promise.resolve(results.shift() ?? { ok: true, id: `wamid.${suffix}.${Math.random()}` });
    },
  };
}
// Los avisos se programan en horario de atención: se despacha desde el futuro cercano de cada uno.
const run = async (api: ReturnType<typeof fakeApi>, id: string, after = 0) => {
  const m = await prisma.message.findUniqueOrThrow({ where: { id } });
  await dispatchOutbound(prisma, api, new Date(m.scheduledAt.getTime() + after), { tenantId });
  return prisma.message.findUniqueOrThrow({ where: { id } });
};
const newOrder = async (phone: string) => {
  const order = await createOrder(prisma, { tenantId, customer: { fullName: "Laura Gómez", phone }, device: { type: "Ventilador", fault: "No gira" } });
  const notice = await prisma.message.findFirstOrThrow({ where: { orderId: order.id } });
  return { order, notice };
};
const agent = (phone: string, body: string) => recordMessage(prisma, { tenantId, phone, role: "AGENT", body });

describe("envío por WhatsApp", () => {
  it("sin mensajes del cliente sale la plantilla aprobada", async () => {
    const { order, notice } = await newOrder("3150000001");
    const api = fakeApi();
    const after = await run(api, notice.id);

    expect(after.status).toBe("SENT");
    expect(after.externalId).toContain("wamid.");
    expect(api.sent[0]!.to).toBe("+573150000001");
    expect(api.sent[0]!.payload).toMatchObject({ type: "template", template: { name: "cetronik_recepcion", language: { code: "es" } } });
    expect(JSON.stringify(api.sent[0]!.payload)).toContain(order.code);

    await run(api, notice.id);
    expect(api.sent).toHaveLength(1); // no se repite
  });

  it("si el cliente escribió hace poco sale el mismo texto del chat", async () => {
    await recordMessage(prisma, { tenantId, phone: "+573150000002", role: "CUSTOMER", body: "Hola" });
    const message = await agent("+573150000002", "¿Transferencia o efectivo?");
    const api = fakeApi();
    expect((await run(api, message.id)).status).toBe("SENT");
    expect(api.sent[0]!.payload).toEqual({ type: "text", text: { body: "¿Transferencia o efectivo?" } });
  });

  it("manda archivos, ubicación y reacciones como en WhatsApp", async () => {
    const hello = await recordMessage(prisma, { tenantId, phone: "+573150000006", role: "CUSTOMER", body: "Hola", externalId: `wamid.in.${suffix}` });
    const conversationId = hello.conversationId!;
    const pdf = await sendAgentFile(prisma, tenantId, conversationId, { bytes: Buffer.from("%PDF-1.4 prueba"), fileName: "cuenta.pdf", caption: "Tu cuenta" });
    const api = fakeApi();
    expect((await run(api, pdf.id)).status).toBe("SENT");
    expect(api.uploaded).toEqual(["cuenta.pdf"]);
    expect(api.sent[0]!.payload).toEqual({ type: "document", document: { id: "media.1", filename: "cuenta.pdf", caption: "Tu cuenta" } });

    const place = await sendShopLocation(prisma, tenantId, conversationId, undefined, hello.id);
    await reactToMessage(prisma, tenantId, hello.id, "👍");
    await run(api, place.id);
    expect(api.sent.map((s) => s.payload.type)).toEqual(["document", "reaction", "location"]);
    expect(api.sent[2]!.payload).toMatchObject({ context: { message_id: `wamid.in.${suffix}` } });
    expect((await prisma.message.findUniqueOrThrow({ where: { id: hello.id } })).reactionOutPending).toBe(false);
  });

  it("cada tipo de archivo sale como tal y un fallo al subirlo se trata igual que al enviar", async () => {
    const hello = await recordMessage(prisma, { tenantId, phone: "+573150000007", role: "CUSTOMER", body: "Hola", externalId: `wamid.in2.${suffix}` });
    const media = async (kind: "image" | "video" | "voice", mimeType: string, body = "") => {
      const m = await recordMessage(prisma, { tenantId, phone: "+573150000007", role: "AGENT", body, kind });
      await prisma.messageMedia.create({ data: { messageId: m.id, mimeType, sizeBytes: 1, sha256: "x", data: new Uint8Array([1]) } });
      return m.id;
    };
    const api = fakeApi();
    await run(api, await media("image", "image/jpeg", "Así quedó"));
    await run(api, await media("video", "video/mp4"));
    await run(api, await media("voice", "audio/ogg"));
    await run(api, await media("voice", "audio/desconocido"));
    expect(api.sent.map((s) => s.payload.type)).toEqual(["image", "video", "audio", "audio"]);
    expect(api.sent[0]!.payload).toMatchObject({ image: { id: "media.1", caption: "Así quedó" } });
    expect(api.uploaded).toEqual(["archivo.jpg", "archivo.mp4", "archivo.ogg", "archivo.bin"]);

    const broken = (retry: boolean) => ({ ...fakeApi(), upload: () => Promise.resolve<SendResult>({ ok: false, retry, error: "x" }) });
    const id = await media("video", "video/mp4");
    expect((await run(broken(true), id)).status).toBe("QUEUED");
    expect((await run(broken(false), id)).status).toBe("FAILED");

    const lost = await recordMessage(prisma, { tenantId, phone: "+573150000007", role: "AGENT", body: "", kind: "image" });
    expect((await run(fakeApi(), lost.id)).status).toBe("FAILED");

    // Quitar la reacción: se reintenta si Meta no respondió y se abandona si la rechaza.
    await reactToMessage(prisma, tenantId, hello.id, "");
    const pending = async () => (await prisma.message.findUniqueOrThrow({ where: { id: hello.id } })).reactionOutPending;
    await dispatchOutbound(prisma, fakeApi([{ ok: false, retry: true, error: "500" }]), new Date(), { tenantId });
    expect(await pending()).toBe(true);
    await dispatchOutbound(prisma, fakeApi([{ ok: false, retry: false, error: "400" }]), new Date(), { tenantId });
    expect(await pending()).toBe(false);
  });

  it("la cotización sale con botones para aprobar o rechazar, también sobre la foto", async () => {
    const phone = "+573150000008";
    await recordMessage(prisma, { tenantId, phone, role: "CUSTOMER", body: "Hola" });
    const notice = async (template: string, body: string, kind?: "image") => {
      const m = await recordMessage(prisma, { tenantId, phone, role: "BOT", template, body, kind });
      if (kind) await prisma.messageMedia.create({ data: { messageId: m.id, mimeType: "image/jpeg", sizeBytes: 1, sha256: "x", data: new Uint8Array([1]) } });
      return m.id;
    };
    const action = { buttons: [{ type: "reply", reply: { id: "APPROVE", title: "Aprobar" } }, { type: "reply", reply: { id: "REJECT", title: "Rechazar" } }] };
    const api = fakeApi();

    await run(api, await notice("quote", "El valor es $ 40.000"));
    await run(api, await notice("reception_quote", "Recibimos tu equipo", "image"));
    await run(api, await notice("quote", "x".repeat(1025)));
    await run(api, await notice("delivered", "Gracias"));

    expect(api.sent[0]!.payload).toEqual({ type: "interactive", interactive: { type: "button", body: { text: "El valor es $ 40.000" }, action } });
    expect(api.sent[1]!.payload).toEqual({ type: "interactive", interactive: { type: "button", header: { type: "image", image: { id: "media.1" } }, body: { text: "Recibimos tu equipo" }, action } });
    expect(api.sent.slice(2).map((m) => m.payload.type)).toEqual(["text", "text"]);
  });

  it("un texto libre fuera de la ventana queda fallido", async () => {
    const message = await agent("+573150000003", "Hola");
    const api = fakeApi();
    expect((await run(api, message.id)).status).toBe("FAILED");
    expect(api.sent).toHaveLength(0);
  });

  it("reintenta lo que Meta no recibió y abandona lo rechazado o lo muy viejo", async () => {
    const a = await newOrder("3150000004");
    expect((await run(fakeApi([{ ok: false, retry: true, error: "500" }]), a.notice.id)).status).toBe("QUEUED");
    expect((await run(fakeApi([{ ok: false, retry: false, error: "400" }]), a.notice.id)).status).toBe("FAILED");

    const b = await newOrder("3150000005");
    const api = fakeApi();
    expect((await run(api, b.notice.id, MAX_DELAY + 1000)).status).toBe("FAILED");
    expect(api.sent).toHaveLength(0);
  });
});

describe("plantillas", () => {
  const order = {
    code: "A-00", deviceType: "Ventilador", brand: "Samurai", finalPrice: 45000, returnReason: null,
    customer: { fullName: "Laura Gómez" }, quotes: [], payments: [],
  };

  it("cada aviso tiene su plantilla y sus variables", () => {
    for (const key of ["reception", "reception_agreed", "quote_reminder", "return_rejected", "pickup_daily", "delivered", "pickup_30d", "pickup_final"]) {
      expect(templateFor(key, order)!.params).toEqual(["Laura", "ventilador Samurai", "A-00"]);
    }
    for (const key of ["reception_quote", "quote", "quote_updated", "ready", "return_unrepairable"]) {
      expect(templateFor(key, order)!.params).toHaveLength(4);
    }
    expect(templateFor("ready", { ...order, payments: [{ amount: 45000 }] })!.name).toBe("cetronik_listo_para_recoger");
    expect(templateFor("otra", order)).toBeNull();
  });
});

describe("Cloud API de envío", () => {
  const reply = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));
  const text: WhatsAppPayload = { type: "text", text: { body: "Hola" } };

  it("devuelve el id o dice si conviene reintentar", async () => {
    const send = (f: typeof fetch) => createWhatsAppSendApi("token", f).send("123", "+573150000000", text);
    expect(await send(reply(200, { messages: [{ id: "wamid.1" }] }))).toEqual({ ok: true, id: "wamid.1" });
    expect(await send(reply(400, { error: { code: 131030, message: "no permitido" } }))).toMatchObject({ ok: false, retry: false });
    expect(await send(reply(503, {}))).toMatchObject({ ok: false, retry: true });
    expect(await send(() => Promise.reject(new Error("red")))).toEqual({ ok: false, retry: false, error: "red" });
    const file = { data: Buffer.from("x"), mimeType: "text/plain", fileName: "a.txt" };
    expect(await createWhatsAppSendApi("token", reply(200, { id: "media.9" })).upload("123", file)).toEqual({ ok: true, id: "media.9" });
    expect(await createWhatsAppSendApi("token").send("../x", "+57", text)).toMatchObject({ ok: false, retry: false });
  });
});
