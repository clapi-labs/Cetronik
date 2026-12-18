import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { createOrder } from "../services/orders.js";
import { registerWebhooks } from "../webhooks/routes.js";
import { handleTelegramUpdate } from "./engine.js";
import type { TelegramApi } from "./telegram.js";

/** El bot conectado al webhook real: firma, chat autorizado, deduplicación y respuesta al usuario. */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const SECRET = "tg_" + "k".repeat(40);
// Con la hora como base y no al azar: los negocios de corridas anteriores siguen en la base, y un chat repetido
// haría que el webhook encuentre el negocio equivocado (#27).
const CHAT = String(Date.now() * 10 + 1);
let app: FastifyInstance;
let tenantId: string;
// Con la hora como base: un update_id de una corrida anterior queda en InboundEvent y se descartaría como reenvío (#27).
let updateId = Date.now() * 1000 + 500;
const sent: { chat: string; text: string }[] = [];

const api: TelegramApi = {
  downloadFile: () => Promise.reject(new Error("sin fotos en esta prueba")),
  send: (chat, text) => {
    sent.push({ chat, text });
    return Promise.resolve();
  },
};

const post = (body: unknown, secret: string | null = SECRET) =>
  app.inject({
    method: "POST",
    url: "/webhooks/telegram",
    headers: { "content-type": "application/json", ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}) },
    payload: JSON.stringify(body),
  });
const text = (t: string, chat = CHAT, id = ++updateId) => ({ update_id: id, message: { chat: { id: Number(chat) }, text: t } });

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `botwh-${suffix}`, telegramChatIds: [CHAT] } })).id;
  app = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
  await registerWebhooks(app, prisma, { telegramSecret: SECRET }, { telegram: (m, ctx) => handleTelegramUpdate({ prisma, api }, m, ctx) });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("bot detrás del webhook", () => {
  it("un mensaje de Daniel llega al bot y recibe respuesta en su chat", async () => {
    const res = await post(text("/start"));
    expect(res.statusCode).toBe(200);
    expect(sent.at(-1)).toMatchObject({ chat: CHAT });
    expect(sent.at(-1)!.text).toContain("Registrar equipo");
  });

  it("registrar equipos ya no se hace por Telegram: la plantilla y /nuevo mandan al portal y no crean nada", async () => {
    const tpl = ["Nombre: Ana María Torres", "Celular: 3001000001", "Equipo: Lavadora", "Falla: No enciende", "Autorizó datos: sí"].join("\n");
    expect((await post(text(tpl))).statusCode).toBe(200);
    expect(sent.at(-1)!.text).toContain("desde el portal");
    expect((await post(text("/nuevo"))).statusCode).toBe(200);
    expect(sent.at(-1)!.text).toContain("desde el portal");
    expect(await prisma.order.count({ where: { tenantId } })).toBe(0);
    // El equipo se registra por el portal (aquí, el mismo servicio que usa su API) y el bot lo sigue atendiendo.
    await createOrder(prisma, { tenantId, customer: { fullName: "Ana María Torres", phone: "3001000001" }, device: { type: "Lavadora", fault: "No enciende" } });
  });

  it("una instrucción en lenguaje natural pasa por confirmación", async () => {
    await post(text("para el equipo A-00 la cotización es de 190000"));
    expect(sent.at(-1)!.text).toContain("nada cambia hasta que confirmes");
    expect((await prisma.order.findFirstOrThrow({ where: { tenantId, code: "A-00" } })).status).toBe("RECEIVED");
    await post(text("sí"));
    expect((await prisma.order.findFirstOrThrow({ where: { tenantId, code: "A-00" } })).status).toBe("QUOTE_SENT");
  });

  it("el mismo update reenviado por Telegram no se procesa dos veces", async () => {
    const id = ++updateId;
    await post(text("/start", CHAT, id));
    const before = sent.length;
    const again = await post(text("/start", CHAT, id));
    expect(again.statusCode).toBe(200);
    expect(sent.length).toBe(before);
  });

  it("un chat que no es de Daniel no recibe nada ni toca datos", async () => {
    const before = sent.length;
    const res = await post(text("/nuevo", "999000111"));
    expect(res.statusCode).toBe(200);
    expect(sent.length).toBe(before);
  });

  it("sin el secret token correcto se rechaza y el bot no se entera", async () => {
    const before = sent.length;
    expect((await post(text("/start"), "otro-secreto-" + "z".repeat(30))).statusCode).toBe(401);
    expect((await post(text("/start"), null)).statusCode).toBe(401);
    expect(sent.length).toBe(before);
  });

  it("una falla inesperada responde 500 y el update se puede reintentar", async () => {
    const broken = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
    let calls = 0;
    await registerWebhooks(
      broken,
      prisma,
      { telegramSecret: SECRET },
      {
        telegram: (m, ctx) => {
          calls++;
          return calls === 1 ? Promise.reject(new Error("base caída")) : handleTelegramUpdate({ prisma, api }, m, ctx);
        },
      },
    );
    const body = JSON.stringify(text("/start", CHAT, ++updateId));
    const go = () =>
      broken.inject({ method: "POST", url: "/webhooks/telegram", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET }, payload: body });
    expect((await go()).statusCode).toBe(500);
    expect((await go()).statusCode).toBe(200);
    await broken.close();
  });
});
