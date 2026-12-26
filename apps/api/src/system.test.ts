import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, type UserRole } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { forbiddenReason } from "./auth/roles.js";
import { SESSION_COOKIE } from "./auth/session.js";
import { recordMessage } from "./services/conversations.js";
import { systemHealth, systemUsage } from "./services/system.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const PASSWORD = "frase larga de prueba 2026";
let app: FastifyInstance;
let tenantId: string;
let n = 0;

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "s".repeat(40), NODE_ENV: "test", WHATSAPP_MODE: "api" });
  tenantId = (await prisma.tenant.create({ data: { name: `sys-${suffix}`, whatsappNumberId: `8${Date.now()}` } })).id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function signIn(role: UserRole) {
  const username = `${role.toLowerCase()}_sys_${suffix}_${++n}`;
  const user = await prisma.user.create({ data: { tenantId, username, name: role, role, passwordHash: await hashPassword(PASSWORD) } });
  const remoteAddress = `10.88.0.${n}`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: PASSWORD }, remoteAddress });
  const cookie = `${SESSION_COOKIE}=${r.cookies.find((c) => c.name === SESSION_COOKIE)!.value}`;
  const call = (method: "GET" | "POST" | "PATCH" | "PUT", url: string, payload?: object) => app.inject({ method, url, payload, headers: { cookie }, remoteAddress });
  return { id: user.id, call };
}

describe("cuenta del desarrollador", () => {
  it("el desarrollador puede todo; Salud y Costos no los ve ni el dueño", () => {
    for (const route of ["/system/health", "/system/usage", "/dashboard", "/users"]) expect(forbiddenReason("DEV", route)).toBeNull();
    expect(forbiddenReason("OWNER", "/system/health")).toMatch(/desarrollador/);
    expect(forbiddenReason("OWNER", "/dashboard")).toBeNull();
    expect(forbiddenReason("OWNER", undefined)).toBeNull();
  });

  it("el dueño no la ve, no la cambia ni puede crear otra", async () => {
    const dev = await signIn("DEV");
    const owner = await signIn("OWNER");
    const list = (await owner.call("GET", "/users")).json<{ id: string }[]>();
    expect(list.map((u) => u.id)).not.toContain(dev.id);
    expect((await dev.call("GET", "/users")).json<{ id: string }[]>().map((u) => u.id)).toContain(dev.id);
    expect((await owner.call("PATCH", `/users/${dev.id}`, { active: false })).statusCode).toBe(404);
    expect((await owner.call("POST", `/users/${dev.id}/password`, { password: "otra frase larga 2026" })).statusCode).toBe(404);
    expect((await owner.call("POST", "/users", { username: `x_${suffix}`, name: "X", role: "DEV", password: PASSWORD })).statusCode).toBe(400);
    expect((await owner.call("GET", "/system/usage")).statusCode).toBe(403);
    expect((await dev.call("PATCH", `/users/${owner.id}`, { name: "Dueño" })).statusCode).toBe(200);
  });

  it("muestra la salud y cuánto se consume", async () => {
    const dev = await signIn("DEV");
    const phone = "+573160000001";
    const inbound = await recordMessage(prisma, { tenantId, phone, role: "CUSTOMER", body: "Hola" });
    const stuck = await recordMessage(prisma, { tenantId, phone, role: "AGENT", body: "en cola" });
    await prisma.message.update({ where: { id: stuck.id }, data: { scheduledAt: new Date(Date.now() - 600_000) } });
    const sent = await recordMessage(prisma, { tenantId, phone, role: "BOT", body: "aviso" });
    await prisma.message.update({ where: { id: sent.id }, data: { status: "SENT", sentAt: new Date(), sentAsTemplate: "cetronik_entrega" } });

    const health = (await dev.call("GET", "/system/health")).json<{ database: { up: boolean; sizeBytes: number }; whatsapp: { configured: boolean; stuck: number; lastReceivedAt: string } }>();
    expect(health.database.up).toBe(true);
    expect(health.database.sizeBytes).toBeGreaterThan(0);
    expect(health.whatsapp).toMatchObject({ stuck: 1, lastReceivedAt: inbound.createdAt.toISOString() });
    expect((await systemHealth(prisma, tenantId, { whatsappToken: true })).whatsapp.configured).toBe(true);
    // En modo manual lo que está en cola espera a una persona: no cuenta como atascado.
    expect((await systemHealth(prisma, tenantId, { whatsappToken: true, manual: true })).whatsapp.stuck).toBe(0);

    expect((await systemUsage(prisma, tenantId)).costs).toEqual({ whatsapp: null, server: null, total: 0 });
    const saved = await dev.call("PUT", "/system/costs", { templateCost: 50, serverMonthlyCost: 20000 });
    expect(saved.json()).toMatchObject({ messages: { sent: 1, templates: 1, free: 0, received: 1, byTemplate: [{ name: "cetronik_entrega", count: 1 }] }, costs: { whatsapp: 50, server: 20000, total: 20050 } });
    expect((await dev.call("PUT", "/system/costs", { templateCost: -1, serverMonthlyCost: null })).statusCode).toBe(400);
  });
});
