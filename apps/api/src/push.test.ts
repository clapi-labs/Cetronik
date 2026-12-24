import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { SESSION_COOKIE } from "./auth/session.js";
import { receiveWhatsApp } from "./services/inbound.js";
import { allowedEndpoint, failedPush, getVapidKeys, inboundPush, notify, setPushSender, type PushMessage } from "./services/push.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const PASSWORD = "frase larga de avisos 2026";
let app: FastifyInstance;
let tenantId: string;
let n = 0;
let sent: { endpoint: string; message: PushMessage }[] = [];

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "p".repeat(40), NODE_ENV: "test" });
  tenantId = (await prisma.tenant.create({ data: { name: `push-${suffix}` } })).id;
});
afterEach(() => {
  setPushSender();
  sent = [];
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const capture = () =>
  setPushSender((sub, payload) => {
    sent.push({ endpoint: sub.endpoint, message: JSON.parse(payload) as PushMessage });
    return Promise.resolve();
  });

async function device() {
  const username = `avisos_${suffix}_${++n}`;
  await prisma.user.create({ data: { tenantId, username, name: "Tío", passwordHash: await hashPassword(PASSWORD) } });
  const remoteAddress = `10.99.0.${n}`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: PASSWORD }, remoteAddress });
  const cookie = `${SESSION_COOKIE}=${r.cookies.find((c) => c.name === SESSION_COOKIE)!.value}`;
  const call = (method: "GET" | "POST" | "DELETE", url: string, payload?: object) => app.inject({ method, url, payload, headers: { cookie, origin: "https://cetronik.example" }, remoteAddress });
  const endpoint = `https://fcm.googleapis.com/fcm/send/${suffix}-${n}`;
  const subscribe = () => call("POST", "/push", { subscription: { endpoint, keys: { p256dh: "p", auth: "a" } } });
  return { call, endpoint, subscribe };
}

describe("notificaciones", () => {
  it("solo acepta los servicios de avisos de los navegadores", () => {
    expect(allowedEndpoint("https://web.push.apple.com/abc")).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://evil.example/x", "https://fcm.googleapis.com:8443/x", "no es url"]) {
      expect(allowedEndpoint(bad), bad).toBe(false);
    }
  });

  it("cada dispositivo activa las suyas, recibe la prueba y deja de recibir al cerrar sesión", async () => {
    capture();
    const a = await device();
    const b = await device();
    expect((await a.call("GET", "/push")).json()).toEqual({ publicKey: (await getVapidKeys(prisma)).publicKey });
    expect((await a.subscribe()).statusCode).toBe(204);
    expect((await b.subscribe()).statusCode).toBe(204);
    expect((await a.call("POST", "/push", { subscription: { endpoint: "https://evil.example/x", keys: { p256dh: "p", auth: "a" } } })).statusCode).toBe(400);

    expect((await a.call("POST", "/push/test")).json()).toEqual({ sent: 1 });
    expect(await notify(prisma, tenantId, failedPush("+573000000000"))).toBe(2);

    expect((await b.call("POST", "/auth/logout")).statusCode).toBeLessThan(300);
    expect(await notify(prisma, tenantId, failedPush("+573000000000"))).toBe(1);
    expect((await a.call("DELETE", "/push", { endpoint: a.endpoint })).statusCode).toBe(204);
    expect(await notify(prisma, tenantId, failedPush("+573000000000"))).toBe(0);
  });

  it("borra la suscripción que ya no existe y aguanta un fallo del envío", async () => {
    const a = await device();
    await a.subscribe();
    const logs: string[] = [];
    setPushSender(() => Promise.reject(Object.assign(new Error("caído"), { statusCode: 500 })));
    expect(await notify(prisma, tenantId, failedPush("1"), { log: (m) => logs.push(m) })).toBe(0);
    expect(logs[0]).toContain("500");
    setPushSender(() => Promise.reject(new Error("sin red")));
    await notify(prisma, tenantId, failedPush("1"), { log: (m) => logs.push(m) });
    expect(logs.at(-1)).toContain("sin red");
    setPushSender(() => Promise.reject(Object.assign(new Error("gone"), { statusCode: 410 })));
    await notify(prisma, tenantId, failedPush("1"));
    expect(await prisma.pushSubscription.count({ where: { endpoint: a.endpoint } })).toBe(0);
  });

  it("avisa cuando escribe un cliente y cuando se registra un equipo en otro dispositivo", async () => {
    capture();
    const a = await device();
    const b = await device();
    await a.subscribe();
    await b.subscribe();

    const got: PushMessage[] = [];
    await receiveWhatsApp(prisma, { id: `wamid.push.${suffix}`, from: "573170000001", type: "text", text: "*Hola* " + "x".repeat(300) } as never, { tenantId }, { notify: (p) => got.push(p) });
    expect(got[0]).toMatchObject({ title: "+573170000001", url: "/conversaciones?tel=%2B573170000001" });
    expect(got[0]!.body.startsWith("Hola")).toBe(true);
    expect(got[0]!.body.length).toBe(180);
    expect(inboundPush({ phone: "+57", name: "Ana", text: "Aprobar", answer: { answer: "APPROVE", code: "A-01" } }).title).toBe("Ana aprobó la cotización");
    expect(inboundPush({ phone: "+57", text: "Rechazar", answer: { answer: "REJECT", code: "A-01" } }).title).toBe("+57 rechazó la cotización");

    sent = [];
    const r = await a.call("POST", "/orders", { customerName: "Cliente Aviso", customerPhone: "3170000002", deviceType: "Licuadora", fault: "No prende" });
    expect(r.statusCode).toBe(201);
    await expect.poll(() => sent.map((s) => s.endpoint)).toEqual([b.endpoint]);
    expect(sent[0]!.message.title).toMatch(/^Equipo nuevo /);
  });
});
