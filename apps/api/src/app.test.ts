import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { createSession, readSession } from "./auth/session.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";

const prisma = new PrismaClient();
const SECRET = "x".repeat(40);
const suffix = Date.now().toString(36);
const userA = `a_${suffix}`;
const userB = `b_${suffix}`;
let app: FastifyInstance;
let tenantA: string;
let tenantB: string;
let cookieA = "";

const customer = { fullName: "Laura Beltrán Ríos", phone: "3001112233" };
const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);

async function login(username: string, password: string, remoteAddress = "127.0.0.1") {
  return app.inject({ method: "POST", url: "/auth/login", payload: { username, password }, remoteAddress });
}

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: SECRET, NODE_ENV: "test" });
  const ta = await prisma.tenant.create({ data: { name: `A ${suffix}` } });
  const tb = await prisma.tenant.create({ data: { name: `B ${suffix}` } });
  tenantA = ta.id;
  tenantB = tb.id;
  const hash = await hashPassword("clave-segura-123");
  await prisma.user.create({ data: { username: userA, passwordHash: hash, tenantId: tenantA } });
  await prisma.user.create({ data: { username: userB, passwordHash: hash, tenantId: tenantB } });
  const res = await login(userA, "clave-segura-123");
  cookieA = `${res.cookies[0]!.name}=${res.cookies[0]!.value}`;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const get = (url: string, cookie = cookieA) => app.inject({ method: "GET", url, headers: { cookie } });

describe("sesión", () => {
  it("login correcto entrega cookie HttpOnly", async () => {
    const res = await login(userA, "clave-segura-123");
    expect(res.statusCode).toBe(200);
    expect(res.cookies[0]!.httpOnly).toBe(true);
    expect(res.cookies[0]!.sameSite).toBe("Lax");
  });
  it("rechaza clave incorrecta y usuario inexistente con el mismo mensaje", async () => {
    const bad = await login(userA, "otra-clave");
    const none = await login(`no_existe_${suffix}`, "clave-segura-123");
    expect(bad.statusCode).toBe(401);
    expect(none.statusCode).toBe(401);
    expect(bad.json().error).toBe(none.json().error);
  });
  it("las rutas protegidas exigen sesión", async () => {
    for (const url of ["/orders", "/dashboard", "/expenses", "/auth/me"]) {
      expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    }
  });
  it("una sesión alterada o vencida no sirve", () => {
    const token = createSession({ uid: "u", tid: "t", sv: 0 }, SECRET);
    expect(readSession(token, SECRET)).not.toBeNull();
    expect(readSession(token + "x", SECRET)).toBeNull();
    expect(readSession(token, "otro-secreto-distinto-de-32-caracteres!!")).toBeNull();
    expect(readSession(token, SECRET, Date.now() + 15 * 86_400_000)).toBeNull();
  });
  it("limita los intentos de login por IP", async () => {
    const codes: number[] = [];
    // Usuarios distintos desde la misma IP: solo actúa el límite por IP (8 por minuto).
    for (let i = 0; i < 12; i++) codes.push((await login(`fuerza_ip_${suffix}_${i}`, "x", "10.9.9.9")).statusCode);
    expect(codes.slice(0, 8).every((c) => c === 401)).toBe(true);
    expect(codes.slice(8).every((c) => c === 429)).toBe(true);
    // Y desde otra IP distinta el acceso legítimo sigue funcionando.
    expect((await login(userA, "clave-segura-123", "10.8.8.8")).statusCode).toBe(200);
  });
  it("bloquea un usuario tras 5 fallos aunque cambie de IP, sin revisar la contraseña", async () => {
    const u = `lock_${suffix}`;
    await prisma.user.create({ data: { username: u, passwordHash: await hashPassword("clave-segura-123"), tenantId: tenantA } });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await login(u, "mala", `10.7.${i}.1`)).statusCode);
    expect(codes).toEqual([401, 401, 401, 401, 401]);
    // Bloqueado: ni la contraseña correcta entra, desde ninguna IP.
    const locked = await login(u, "clave-segura-123", "10.7.99.1");
    expect(locked.statusCode).toBe(429);
    expect(locked.headers["retry-after"]).toBeDefined();
    expect(locked.cookies).toHaveLength(0);
  });
});

describe("órdenes y aislamiento entre negocios", () => {
  it("lista y busca por código, nombre y celular", async () => {
    const o = await createOrder(prisma, { tenantId: tenantA, customer, device: { type: "Nevera", fault: "No enfría" } });
    const byCode = (await get(`/orders?q=${o.code.toLowerCase()}`)).json();
    expect(byCode.map((x: { code: string }) => x.code)).toContain(o.code);
    expect((await get("/orders?q=beltr%C3%A1n")).json().length).toBeGreaterThan(0);
    expect((await get("/orders?q=300%201112233")).json().length).toBeGreaterThan(0);
  });
  it("otro negocio no ve ni puede abrir las órdenes", async () => {
    const o = await createOrder(prisma, { tenantId: tenantA, customer, device: { type: "TV", fault: "x" } });
    const resB = await login(userB, "clave-segura-123");
    const cookieB = `${resB.cookies[0]!.name}=${resB.cookies[0]!.value}`;
    expect((await get("/orders", cookieB)).json()).toEqual([]);
    expect((await get(`/orders/${o.id}`, cookieB)).statusCode).toBe(404);
    expect((await get(`/orders/${o.id}`)).statusCode).toBe(200);
  });
});

describe("gastos y panel contable", () => {
  it("calcula ingresos, gastos y utilidad", async () => {
    // Un negocio limpio para que las cifras sean exactas.
    const t = await prisma.tenant.create({ data: { name: `C ${suffix}` } });
    const u = `c_${suffix}`;
    await prisma.user.create({ data: { username: u, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
    const r = await login(u, "clave-segura-123");
    const cookie = `${r.cookies[0]!.name}=${r.cookies[0]!.value}`;

    // Lavadora reparada y entregada: 100.000, con abono de 20.000
    const a = await createOrder(prisma, { tenantId: t.id, customer, device: { type: "Lavadora", fault: "x" }, deposit: { amount: 20000, paid: true } });
    await sendQuote(prisma, a.id, { laborCost: 60000, partsCost: 40000 });
    await answerQuote(prisma, a.id, { kind: "APPROVE" });
    await changeStatus(prisma, a.id, "READY");
    await changeStatus(prisma, a.id, "DELIVERED");
    // Nevera devuelta sin reparar
    const b = await createOrder(prisma, { tenantId: t.id, customer, device: { type: "Nevera", fault: "x" } });
    await changeStatus(prisma, b.id, "RETURN_READY", { returnReason: "Sin repuesto" });
    // Abono pendiente de otro equipo en el local
    await createOrder(prisma, { tenantId: t.id, customer, device: { type: "TV", fault: "x" }, deposit: { amount: 15000, paid: false } });

    const create = await app.inject({
      method: "POST", url: "/expenses", headers: { cookie },
      payload: { concept: "Tarjeta de control", category: "Repuestos", amount: 30000, orderCode: a.code },
    });
    expect(create.statusCode).toBe(201);

    const d = (await get(`/dashboard?from=${today}&to=${today}`, cookie)).json();
    expect(d.income).toEqual({ total: 100000, deposits: 20000, balances: 80000 });
    expect(d.expenses.total).toBe(30000);
    expect(d.profit).toBe(70000);
    expect(d.repaired).toEqual({ count: 1, byType: [{ type: "Lavadora", count: 1 }] });
    expect(d.returned.count).toBe(1);
    expect(d.received.count).toBe(3);
    expect(d.current.pendingDepositsAmount).toBe(15000);
    expect(d.current.awaitingPickup).toBe(1);
    expect(d.daily).toHaveLength(1);
  });

  it("valida entradas de gastos y rangos", async () => {
    const bad = await app.inject({ method: "POST", url: "/expenses", headers: { cookie: cookieA }, payload: { concept: "x", amount: -5 } });
    expect(bad.statusCode).toBe(400);
    const noOrder = await app.inject({ method: "POST", url: "/expenses", headers: { cookie: cookieA }, payload: { concept: "x", amount: 1000, orderCode: "Q-77" } });
    expect(noOrder.statusCode).toBe(400);
    expect((await get("/dashboard?from=2026-12-10&to=2026-12-01")).statusCode).toBe(400);
  });

  it("un gasto ajeno no se puede borrar", async () => {
    const e = await prisma.expense.create({ data: { tenantId: tenantB, concept: "ajeno", amount: 1000 } });
    const res = await app.inject({ method: "DELETE", url: `/expenses/${e.id}`, headers: { cookie: cookieA } });
    expect(res.statusCode).toBe(404);
    expect(await prisma.expense.count({ where: { id: e.id } })).toBe(1);
  });
});
