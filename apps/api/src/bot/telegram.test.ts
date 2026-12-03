import { describe, expect, it } from "vitest";
import { createTelegramApi, isBotToken, setWebhook } from "./telegram.js";

const TOKEN = "123456789:AAH" + "x".repeat(32);

const fakeFetch = (status = 200) => {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const impl = ((url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
    return Promise.resolve(new Response("{}", { status }));
  }) as unknown as typeof fetch;
  return { calls, impl };
};

describe("cliente de la Bot API", () => {
  it("send arma sendMessage de texto plano, sin botones", async () => {
    const f = fakeFetch();
    await createTelegramApi(TOKEN, f.impl).send("42", "hola");
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(f.calls[0]!.body).toEqual({ chat_id: "42", text: "hola" });
  });
  it("html:true solo agrega parse_mode HTML (para la plantilla copiable)", async () => {
    const f = fakeFetch();
    await createTelegramApi(TOKEN, f.impl).send("42", "<pre>x</pre>", { html: true });
    expect(f.calls[0]!.body).toEqual({ chat_id: "42", text: "<pre>x</pre>", parse_mode: "HTML" });
  });
  it("un error HTTP falla sin mostrar el token ni la URL", async () => {
    const f = fakeFetch(429);
    const err = await createTelegramApi(TOKEN, f.impl).send("42", "hola").catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Telegram sendMessage respondió 429");
    expect((err as Error).message).not.toContain(TOKEN);
  });
});

describe("token y webhook", () => {
  it("reconoce la forma de un token de BotFather", () => {
    expect(isBotToken(TOKEN)).toBe(true);
    for (const bad of ["", "abc", "123:short", `x${TOKEN}`, `${TOKEN} `, "123456789:" + "!".repeat(35)]) expect(isBotToken(bad)).toBe(false);
  });
  it("setWebhook manda el secreto, solo «message» y descarta lo pendiente", async () => {
    const f = fakeFetch();
    await setWebhook(TOKEN, "https://cetronik.example/webhooks/telegram", "s".repeat(40), f.impl);
    expect(f.calls[0]!.url).toContain("/setWebhook");
    expect(f.calls[0]!.body).toEqual({
      url: "https://cetronik.example/webhooks/telegram",
      secret_token: "s".repeat(40),
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });
  });
  it("setWebhook rechaza URLs que no son HTTPS y errores del servidor", async () => {
    const f = fakeFetch();
    await expect(setWebhook(TOKEN, "http://x.example/hook", "s".repeat(40), f.impl)).rejects.toThrow("HTTPS");
    expect(f.calls).toHaveLength(0);
    await expect(setWebhook(TOKEN, "https://x.example/hook", "s".repeat(40), fakeFetch(401).impl)).rejects.toThrow("401");
  });
});
