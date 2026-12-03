import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { registerWebhooks } from "../webhooks/routes.js";
import { handleTelegramUpdate } from "./engine.js";
import type { TelegramApi } from "./telegram.js";

/** El bot conectado al webhook real: firma, chat autorizado, deduplicación y respuesta al usuario. */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const SECRET = "tg_" + "k".repeat(40);
const CHAT = String(8_000_000_000 + Math.floor(Math.random() * 1e6));
let app: FastifyInstance;
let tenantId: string;
let updateId = 5_000_000 + Math.floor(Math.random() * 1e6);
const sent: { chat: string; text: string }[] = [];
const answered: string[] = [];

const api: TelegramApi = {
  send: (chat, text) => {
    sent.push({ chat, text });
    return Promise.resolve();
  },
  answerCallback: (id) => {
    answered.push(id);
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
    expect(sent.at(-1)!.text).toContain("/nuevo");
  });

  it("registra un equipo completo solo con updates del webhook", async () => {
    for (const t of ["/nuevo", "Ana María Torres", "3001000001", "Lavadora", "-", "-", "No enciende", "-", "-", "-", "-", "sí", "sí"]) {
      expect((await post(text(t))).statusCode).toBe(200);
    }
    expect(sent.at(-1)!.text).toContain("Código: A-00");
    expect(await prisma.order.count({ where: { tenantId } })).toBe(1);
  });

  it("el botón pulsado (callback_query) se procesa y se responde", async () => {
    const res = await post({ update_id: ++updateId, callback_query: { id: "cbq-1", data: "a:view:A-00", message: { chat: { id: Number(CHAT) } } } });
    expect(res.statusCode).toBe(200);
    expect(answered).toContain("cbq-1");
    expect(sent.at(-1)!.text).toContain("A-00 · Lavadora");
  });

  it("el mismo update reenviado por Telegram no se procesa dos veces", async () => {
    const id = ++updateId;
    await post(text("/orden A-00", CHAT, id));
    const before = sent.length;
    const again = await post(text("/orden A-00", CHAT, id));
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
