import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { SESSION_COOKIE } from "./auth/session.js";
import { nextBusinessWindow } from "./domain/businessHours.js";
import { createOrder } from "./services/orders.js";
import { outboxPush } from "./services/push.js";
import { dispatchDueReminders } from "./services/reminders.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const PASSWORD = "frase larga de prueba 2026";
let app: FastifyInstance;
let tenantId: string;
let cookie: string;

const call = (method: "GET" | "POST", url: string, on = app) => on.inject({ method, url, payload: method === "POST" ? {} : undefined, headers: { cookie }, remoteAddress: "10.89.0.1" });
const register = (phone: string) => createOrder(prisma, { tenantId, customer: { fullName: "Marta Ruiz", phone }, device: { type: "Ventilador", fault: "No gira" } });

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "o".repeat(40), NODE_ENV: "test" });
  tenantId = (await prisma.tenant.create({ data: { name: `outbox-rutas-${suffix}` } })).id;
  const username = `outbox_rutas_${suffix}`;
  await prisma.user.create({ data: { tenantId, username, role: "OWNER", passwordHash: await hashPassword(PASSWORD) } });
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: PASSWORD }, remoteAddress: "10.89.0.1" });
  cookie = `${SESSION_COOKIE}=${r.cookies.find((c) => c.name === SESSION_COOKIE)!.value}`;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("rutas de «Por enviar»", () => {
  it("lista, cuenta, marca como enviado, devuelve y quita", async () => {
    expect((await call("GET", "/auth/me")).json()).toMatchObject({ whatsapp: "manual" });
    const o = await register("3002220001");
    const detail = (await call("GET", `/orders/${o.id}`)).json<{ outbox: { id: string }[] }>();
    const id = detail.outbox[0]!.id;
    expect((await call("GET", "/outbox/count")).json()).toEqual({ count: 1 });
    expect((await call("GET", "/outbox")).json<{ pending: { id: string }[] }>().pending.map((m) => m.id)).toEqual([id]);

    expect((await call("POST", `/outbox/${id}/sent`)).statusCode).toBe(204);
    expect((await call("GET", "/outbox/count")).json()).toEqual({ count: 0 });
    expect((await call("POST", `/outbox/${id}/restore`)).statusCode).toBe(204);
    expect((await call("POST", `/outbox/${id}/discard`)).statusCode).toBe(204);
    expect((await call("POST", `/outbox/${id}/discard`)).statusCode).toBe(400);
  });

  it("con envío por API no hay lista en la ficha del equipo", async () => {
    const api = await buildApp(prisma, { SESSION_SECRET: "o".repeat(40), NODE_ENV: "test", WHATSAPP_MODE: "api" });
    const o = await register("3002220002");
    expect((await call("GET", `/orders/${o.id}`, api)).json()).toMatchObject({ outbox: [] });
    expect((await call("GET", "/auth/me", api)).json()).toMatchObject({ whatsapp: "api" });
    await api.close();
  });

  it("un recordatorio nuevo reemplaza al que nadie envió y avisa al negocio una vez", async () => {
    const o = await register("3002220003");
    await prisma.order.update({ where: { id: o.id }, data: { status: "QUOTE_SENT" } });
    const due = () => prisma.reminder.create({ data: { orderId: o.id, kind: "QUOTE_DAILY", dueAt: new Date(Date.now() - 60_000) } });
    const told: string[] = [];
    const dispatch = () => dispatchDueReminders(prisma, nextBusinessWindow(new Date()), { tenantId, onQueued: (t) => told.push(t) });
    await due();
    expect(await dispatch()).toBe(1);
    await due();
    expect(await dispatch()).toBe(1);
    const notices = await prisma.message.findMany({ where: { orderId: o.id, template: "quote_reminder" }, orderBy: { createdAt: "asc" } });
    expect(notices.map((m) => m.status)).toEqual(["CANCELLED", "QUEUED"]);
    expect(told).toEqual([tenantId, tenantId]);
  });

  it("la notificación dice cuántos hay y abre la lista", () => {
    expect(outboxPush(1)).toMatchObject({ url: "/por-enviar", body: "Hay 1 mensaje listo para enviar por WhatsApp." });
    expect(outboxPush(3).body).toBe("Hay 3 mensajes listos para enviar por WhatsApp.");
  });
});
