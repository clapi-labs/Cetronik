import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { dbIsUp, Watchdog } from "./services/watchdog.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let app: FastifyInstance;

/** Una base que no responde: la misma interfaz que Prisma, pero la consulta falla. */
const brokenDb = { $queryRaw: () => Promise.reject(new Error("connection refused")) } as unknown as PrismaClient;
const hangingDb = { $queryRaw: () => new Promise(() => {}) } as unknown as PrismaClient;

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("chequeo de salud", () => {
  it("responde 200 cuando la base está arriba", async () => {
    const r = await app.inject({ method: "GET", url: "/health" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true });
  });

  it("responde 503 cuando la base cae, sin dar detalles", async () => {
    const down = await buildApp(brokenDb, { SESSION_SECRET: "w".repeat(40), NODE_ENV: "test" });
    const r = await down.inject({ method: "GET", url: "/health" });
    expect(r.statusCode).toBe(503);
    expect(r.json()).toEqual({ ok: false });
    await down.close();
  });

  it("una base colgada cuenta como caída (tope de tiempo)", async () => {
    expect(await dbIsUp(hangingDb, 50)).toBe(false);
    expect(await dbIsUp(prisma)).toBe(true);
  });
});

describe("vigilante", () => {
  it("avisa una sola vez cuando la base cae (tras 2 fallos) y otra cuando se recupera", async () => {
    const alert = vi.fn(async (_m: string) => {});
    let up = true;
    const flaky = { $queryRaw: () => (up ? Promise.resolve([{ "?column?": 1 }]) : Promise.reject(new Error("x"))), tenant: { count: () => Promise.resolve(0) } } as unknown as PrismaClient;
    const w = new Watchdog(flaky, alert);
    up = false;
    await w.check();
    expect(alert).not.toHaveBeenCalled(); // un solo fallo puede ser un parpadeo
    await w.check();
    await w.check();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(String(alert.mock.calls[0]![0])).toContain("base de datos no responde");
    up = true;
    await w.check(new Date("2026-01-05T15:00:00Z")); // sin negocios con resumen pendiente (stub)
    expect(alert).toHaveBeenCalledTimes(2);
    expect(String(alert.mock.calls[1]![0])).toContain("volvió a responder");
  });

  it("avisa una vez por día si el resumen de la mañana no salió", async () => {
    const t = await prisma.tenant.create({ data: { name: `wd-${suffix}`, telegramChatIds: ["123456789"], lastDigestDay: "2026-01-04" } });
    const alert = vi.fn(async (_m: string) => {});
    const w = new Watchdog(prisma, alert);
    await w.check(new Date("2026-01-05T12:30:00Z")); // 7:30 a. m.: todavía hay margen
    expect(alert.mock.calls.filter((c) => String(c[0]).includes("resumen")).length).toBe(0);
    await w.check(new Date("2026-01-05T15:00:00Z")); // 10:00 a. m.: ya debió salir
    await w.check(new Date("2026-01-05T16:00:00Z"));
    expect(alert.mock.calls.filter((c) => String(c[0]).includes("resumen")).length).toBe(1);
    // si salió, no avisa
    await prisma.tenant.update({ where: { id: t.id }, data: { lastDigestDay: "2026-01-06" } });
    const w2 = new Watchdog(prisma, alert);
    const before = alert.mock.calls.length;
    await w2.check(new Date("2026-01-06T15:00:00Z"));
    const stillPending = await prisma.tenant.count({ where: { telegramChatIds: { isEmpty: false }, OR: [{ lastDigestDay: null }, { lastDigestDay: { not: "2026-01-06" } }] } });
    expect(alert.mock.calls.length - before).toBe(stillPending > 0 ? 1 : 0); // otros negocios de pruebas pueden seguir pendientes
    await prisma.tenant.delete({ where: { id: t.id } });
  });

  it("si el aviso no se puede enviar, el vigilante no se rompe", async () => {
    const w = new Watchdog(brokenDb, () => Promise.reject(new Error("telegram caído")), { failuresBeforeAlert: 1 });
    await expect(w.check()).resolves.toBe(false);
  });
});

describe("configuración del aviso", () => {
  const base = { SESSION_SECRET: "s".repeat(40), DATABASE_URL: "postgresql://a:b@localhost/x" };
  it("acepta un chat id numérico y rechaza texto", () => {
    expect(loadConfig({ ...base, ALERT_TELEGRAM_CHAT_ID: "987654321" }).ALERT_TELEGRAM_CHAT_ID).toBe("987654321");
    expect(() => loadConfig({ ...base, ALERT_TELEGRAM_CHAT_ID: "@alguien" })).toThrow(/chat/);
    expect(loadConfig({ ...base, ALERT_TELEGRAM_CHAT_ID: "" }).ALERT_TELEGRAM_CHAT_ID).toBeUndefined(); // Compose pasa las variables sin valor como vacías
  });
});
