/* eslint-disable @typescript-eslint/require-await -- los manejadores simulados deben devolver promesas */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { createOrder } from "../services/orders.js";
import { answerQuote, QuoteAnswerRejected, sendQuote } from "../services/quotes.js";
import { loadWebhookConfig } from "./config.js";
import { registerWebhooks, type WhatsAppInbound, type WhatsAppStatus } from "./routes.js";
import { signWhatsAppBody, verifyWhatsAppSignature } from "./verify.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const WA_SECRET = "meta-app-secret-" + suffix;
const WA_VERIFY = "verify_" + "b".repeat(40);
const NUMBER_ID = `pn-${suffix}`;

let app: FastifyInstance;
let tenantId: string;
let fail = false;
const seen = { wa: [] as WhatsAppInbound[], status: [] as WhatsAppStatus[] };

const wa = (body: unknown, signature?: string) => {
  const raw = JSON.stringify(body);
  return app.inject({
    method: "POST",
    url: "/webhooks/whatsapp",
    headers: { "content-type": "application/json", "x-hub-signature-256": signature ?? signWhatsAppBody(raw, WA_SECRET) },
    payload: raw,
  });
};
const waBody = (messages: unknown[] = [], statuses: unknown[] = [], numberId = NUMBER_ID) => ({
  object: "whatsapp_business_account",
  entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: numberId }, messages, statuses } }] }],
});
const waText = (id: string, text = "hola", from = "573001112233") => ({ id, from, timestamp: "1767225600", type: "text", text: { body: text } });

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `wh-${suffix}`, whatsappNumberId: NUMBER_ID } })).id;
  app = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
  await registerWebhooks(
    app,
    prisma,
    { whatsappAppSecret: WA_SECRET, whatsappVerifyToken: WA_VERIFY },
    {
      whatsappMessage: async (m) => {
        if (fail) throw new Error("falla simulada");
        seen.wa.push(m);
      },
      whatsappStatus: async (s) => void seen.status.push(s),
    },
  );
});
beforeEach(() => {
  fail = false;
  seen.wa.length = 0;
  seen.status.length = 0;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("verificación de firmas (funciones puras)", () => {
  it("firma de WhatsApp sobre el cuerpo crudo", () => {
    const raw = Buffer.from('{"a":1}');
    const sig = signWhatsAppBody(raw, WA_SECRET);
    expect(verifyWhatsAppSignature(raw, sig, WA_SECRET)).toBe(true);
    expect(verifyWhatsAppSignature(raw, sig.toUpperCase().replace("SHA256=", "sha256="), WA_SECRET)).toBe(true);
    // Mismo JSON con otro espaciado: otra firma. Por eso se firma el cuerpo crudo y no el objeto parseado.
    expect(verifyWhatsAppSignature(Buffer.from('{"a": 1}'), sig, WA_SECRET)).toBe(false);
    expect(verifyWhatsAppSignature(raw, sig, "otro-secreto")).toBe(false);
    expect(verifyWhatsAppSignature(raw, sig.replace("sha256=", "sha1="), WA_SECRET)).toBe(false);
    expect(verifyWhatsAppSignature(raw, "sha256=zz", WA_SECRET)).toBe(false);
    expect(verifyWhatsAppSignature(raw, undefined, WA_SECRET)).toBe(false);
  });
});

describe("webhook de WhatsApp", () => {
  it("verificación GET de Meta: solo con el verify token correcto", async () => {
    const ok = await app.inject({ method: "GET", url: `/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${WA_VERIFY}&hub.challenge=123abc` });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toBe("123abc");
    const bad = await app.inject({ method: "GET", url: `/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=123abc` });
    expect(bad.statusCode).toBe(403);
  });
  it("sin firma o con firma inválida responde 401 (R2)", async () => {
    const body = waBody([waText(`wamid.a-${suffix}`)]);
    expect((await wa(body, "sha256=" + "0".repeat(64))).statusCode).toBe(401);
    expect((await wa(body, signWhatsAppBody(JSON.stringify(body), "secreto-equivocado"))).statusCode).toBe(401);
    const unsigned = await app.inject({ method: "POST", url: "/webhooks/whatsapp", headers: { "content-type": "application/json" }, payload: JSON.stringify(body) });
    expect(unsigned.statusCode).toBe(401);
    expect(seen.wa).toHaveLength(0);
  });
  it("un mensaje firmado llega al handler; repetido se procesa una vez (R13)", async () => {
    const body = waBody([waText(`wamid.b-${suffix}`, "¿ya está lista?")]);
    expect((await wa(body)).statusCode).toBe(200);
    expect((await wa(body)).statusCode).toBe(200);
    expect(seen.wa).toEqual([{ id: `wamid.b-${suffix}`, from: "573001112233", timestamp: 1767225600, type: "text", text: "¿ya está lista?", buttonText: null, caption: null, reaction: null, buttonPayload: null }]);
  });
  it("lee el payload de los botones de plantilla e interactivos", async () => {
    await wa(waBody([
      { id: `wamid.c1-${suffix}`, from: "573001112233", timestamp: "1767225600", type: "button", button: { payload: "APPROVE:q1", text: "Aprobar" } },
      { id: `wamid.c2-${suffix}`, from: "573001112233", timestamp: "1767225600", type: "interactive", interactive: { button_reply: { id: "REJECT:q1", title: "Rechazar" } } },
    ]));
    expect(seen.wa.map((m) => m.buttonPayload)).toEqual(["APPROVE:q1", "REJECT:q1"]);
  });
  it("mensajes de otro número del negocio o mal formados se ignoran", async () => {
    await wa(waBody([waText(`wamid.d-${suffix}`)], [], "numero-desconocido"));
    await wa(waBody([{ id: `wamid.e-${suffix}`, from: "+57 300 abc", timestamp: "1", type: "text" }]));
    expect(seen.wa).toHaveLength(0);
  });
  it("estados de entrega: uno por estado, sin duplicados", async () => {
    const st = (status: string) => ({ id: `wamid.out-${suffix}`, status, recipient_id: "573001112233", timestamp: "1767225600" });
    await wa(waBody([], [st("sent"), st("delivered")]));
    await wa(waBody([], [st("delivered"), st("read")]));
    expect(seen.status.map((s) => s.status)).toEqual(["sent", "delivered", "read"]);
  });
  it("si el handler falla, el reintento de Meta sí se procesa", async () => {
    const body = waBody([waText(`wamid.f-${suffix}`)]);
    fail = true;
    expect((await wa(body)).statusCode).toBe(500);
    fail = false;
    expect((await wa(body)).statusCode).toBe(200);
    expect(seen.wa).toHaveLength(1);
  });
});

describe("configuración de webhooks", () => {
  it("sin variables no se registra ninguna ruta", () => {
    expect(loadWebhookConfig({})).toEqual({ whatsappAppSecret: undefined, whatsappVerifyToken: undefined });
  });
  it("rechaza secretos cortos y WhatsApp a medias", () => {
    expect(() => loadWebhookConfig({ WHATSAPP_APP_SECRET: "x".repeat(32), WHATSAPP_VERIFY_TOKEN: "corto" })).toThrow(/32/);
    expect(() => loadWebhookConfig({ WHATSAPP_APP_SECRET: "x".repeat(32) })).toThrow(/van juntos/);
  });
  it("la ruta no existe si no está configurada, y la de Telegram ya no existe nunca", async () => {
    const bare = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
    await registerWebhooks(bare, prisma, {});
    // Ni siquiera con WhatsApp configurado: el bot de Telegram salió del proyecto.
    expect((await app.inject({ method: "POST", url: "/webhooks/telegram", payload: {} })).statusCode).toBe(404);
    expect((await bare.inject({ method: "POST", url: "/webhooks/whatsapp", payload: {} })).statusCode).toBe(404);
    await bare.close();
  });
});

describe("respuesta a cotización por WhatsApp (R3)", () => {
  const customer = { fullName: "Andrea Lucía Mora", phone: "3004445566" };
  const newQuoted = async () => {
    const o = await createOrder(prisma, { tenantId, customer, device: { type: "Nevera", fault: "No enfría" }, deliveredBy: { name: "Hermano", phone: "3117778899" } });
    const q = await sendQuote(prisma, o.id, { laborCost: 50000, partsCost: 30000 });
    return { o, q };
  };

  it("un botón de una cotización ya reemplazada no aprueba la nueva", async () => {
    const { o, q: v1 } = await newQuoted();
    await sendQuote(prisma, o.id, { laborCost: 90000, partsCost: 30000 }); // v2, más cara
    await expect(answerQuote(prisma, o.id, { kind: "APPROVE" }, { quoteId: v1.id, fromPhone: "573004445566", tenantId })).rejects.toBeInstanceOf(QuoteAnswerRejected);
    const after = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(after.status).toBe("QUOTE_SENT");
    expect(after.finalPrice).toBeNull();
  });
  it("otro número no puede responder por la orden de un cliente", async () => {
    const { o, q } = await newQuoted();
    await expect(answerQuote(prisma, o.id, { kind: "REJECT" }, { quoteId: q.id, fromPhone: "573209990000", tenantId })).rejects.toThrow(/no es del cliente/);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("QUOTE_SENT");
  });
  it("otro negocio no puede responder una orden ajena", async () => {
    const { o, q } = await newQuoted();
    await expect(answerQuote(prisma, o.id, { kind: "APPROVE" }, { quoteId: q.id, fromPhone: "573004445566", tenantId: "otro" })).rejects.toThrow(/no encontrada/);
  });
  it("el cliente (o quien entregó el equipo) aprueba la cotización vigente", async () => {
    const a = await newQuoted();
    expect((await answerQuote(prisma, a.o.id, { kind: "APPROVE" }, { quoteId: a.q.id, fromPhone: "573004445566", tenantId })).status).toBe("IN_REPAIR");
    const b = await newQuoted();
    expect((await answerQuote(prisma, b.o.id, { kind: "APPROVE" }, { quoteId: b.q.id, fromPhone: "+57 311 777 8899", tenantId })).status).toBe("IN_REPAIR");
  });
  it("una segunda respuesta a la misma cotización ya no aplica", async () => {
    const { o, q } = await newQuoted();
    await answerQuote(prisma, o.id, { kind: "APPROVE" }, { quoteId: q.id, fromPhone: "573004445566", tenantId });
    await expect(answerQuote(prisma, o.id, { kind: "REJECT" }, { quoteId: q.id, fromPhone: "573004445566", tenantId })).rejects.toThrow(/no tiene una cotización pendiente/);
  });
});

describe("caracteres nulos: se limpian, no se rechazan (el proveedor reintentaría sin fin)", () => {
  const NUL = String.fromCharCode(0);
  it("WhatsApp: el texto y el payload del botón llegan sin el carácter nulo", async () => {
    const msg = { ...waText(`wamid.nul-${suffix}`, `hola${NUL}mundo`), button: { payload: `ok${NUL}1` } };
    const r = await wa(waBody([msg]));
    expect(r.statusCode).toBe(200);
    expect(seen.wa[0]!.text).toBe("holamundo");
    expect(seen.wa[0]!.buttonPayload).toBe("ok1");
  });
});
