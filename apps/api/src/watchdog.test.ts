import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { dbIsUp, Watchdog } from "./services/watchdog.js";

const prisma = new PrismaClient();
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
    const flaky = { $queryRaw: () => (up ? Promise.resolve([{ "?column?": 1 }]) : Promise.reject(new Error("x"))) } as unknown as PrismaClient;
    const w = new Watchdog(flaky, alert);
    up = false;
    await w.check();
    expect(alert).not.toHaveBeenCalled(); // un solo fallo puede ser un parpadeo
    await w.check();
    await w.check();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(String(alert.mock.calls[0]![0])).toContain("base de datos no responde");
    up = true;
    await w.check();
    expect(alert).toHaveBeenCalledTimes(2);
    expect(String(alert.mock.calls[1]![0])).toContain("volvió a responder");
  });

  it("si el aviso no se puede enviar, el vigilante no se rompe", async () => {
    const w = new Watchdog(brokenDb, () => Promise.reject(new Error("logs caídos")), { failuresBeforeAlert: 1 });
    await expect(w.check()).resolves.toBe(false);
  });
});
