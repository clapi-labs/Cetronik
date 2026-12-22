import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { createOrder } from "./services/orders.js";

/**
 * Entradas hostiles o raras: ninguna debe producir un 500 en la API ni un mensaje con detalles internos.
 * Encontró cuatro 500 reales (carácter nulo en mensajes, login y búsqueda; rangos de fecha fuera de lo que guarda la base).
 */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
const NUL = String.fromCharCode(0);
let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "f".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const WEIRD: unknown[] = [
  null, true, "", " ", "x".repeat(5000), -1, 0, 1.5, 1e21, 2 ** 31, 2 ** 53, -(2 ** 31), "9".repeat(30),
  "'; DROP TABLE \"Order\";--", "<script>alert(1)</script>", NUL, `a${NUL}b`, "😀".repeat(50), [], {}, [1, 2], { a: { b: 1 } },
  "2026-02-30", "0000-00-00", "0001-01-01", "9999-12-31", "A-99999999999999999999", "%00", "\\", "../../etc/passwd",
];

describe("HTTP: ninguna entrada produce 500", () => {
  it("todas las rutas que reciben datos", async () => {
    const t = await prisma.tenant.create({ data: { name: `fuzz-${suffix}` } });
    const user = `fz_${suffix}`;
    await prisma.user.create({ data: { username: user, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { username: user, password: "clave-segura-123" }, remoteAddress: "10.99.0.1" });
    const headers = { cookie: `${login.cookies[0]!.name}=${login.cookies[0]!.value}` };
    const o = await createOrder(prisma, { tenantId: t.id, customer: { fullName: "Cliente Fuzz Apellido", phone: "3011111111" }, device: { type: "Lavadora", brand: "LG", fault: "No enciende" } });
    const rem = await prisma.reminder.create({ data: { orderId: o.id, kind: "QUOTE_DAILY", dueAt: new Date(Date.now() - 1000) } });
    const conv = await prisma.conversation.create({ data: { tenantId: t.id, phone: "573011111111" } });
    const exp = await prisma.expense.create({ data: { tenantId: t.id, concept: "x", amount: 1000 } });

    const bad: string[] = [];
    let n = 0;
    const hit = async (method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) => {
      n++;
      const r = await app.inject({ method, url, headers, payload: payload as never, remoteAddress: `10.99.${Math.floor(n / 250)}.${(n % 250) + 1}` });
      if (r.statusCode >= 500) bad.push(`${method} ${url} ${JSON.stringify(payload)?.slice(0, 80) ?? ""} -> ${r.statusCode}`);
      return r;
    };
    for (const w of WEIRD) {
      await hit("POST", "/expenses", { concept: w, amount: w, category: w, spentAt: w, orderCode: w });
      await hit("POST", "/expenses", { concept: "ok", amount: w });
      await hit("PATCH", `/expenses/${exp.id}`, { concept: w, amount: w });
      await hit("PATCH", `/orders/${o.id}/needed-by`, { neededBy: w, day: w });
      await hit("PATCH", `/orders/${o.id}`, { deviceType: w, brand: w, model: w, fault: w, customerName: w, customerPhone: w, deliveredByName: w, deliveredByPhone: w });
      await hit("POST", `/orders/${o.id}/photos`, { imageBase64: w, caption: w });
      await hit("POST", `/reminders/${rem.id}/snooze`, { days: w });
      await hit("POST", `/conversations/${conv.id}/messages`, { text: w, body: w });
      await hit("POST", "/auth/password", { current: w, next: w });
      await hit("POST", "/auth/login", { username: w, password: w });
      await hit("POST", "/auth/login", w);
    }
    for (const q of ["limit=0", "limit=-1", "limit=999999", "limit=abc", "status=NOPE", `q=${"%25".repeat(40)}`, "q=%00", "q=%F0%9F%98%80", `q=${"a".repeat(500)}`]) await hit("GET", `/orders?${q}`);
    for (const q of ["from=2026-02-30&to=2026-03-01", "from=0001-01-01&to=9999-12-31", "from=abc", "view=x", "before=zzz", "before=%00"]) {
      for (const base of ["/dashboard", "/expenses", "/reminders", `/conversations/${conv.id}`, "/conversations"]) await hit("GET", `${base}?${q}`);
    }
    for (const id of ["%00", "x".repeat(300), "..%2F..%2Fetc", "undefined", "null"]) {
      for (const base of ["/orders", "/photos", "/conversations", "/reminders/x/complete", "/expenses"]) await hit("GET", `${base}/${id}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it("las fechas imposibles o fuera de rango se rechazan con un mensaje claro", async () => {
    const t = await prisma.tenant.create({ data: { name: `fechas-${suffix}` } });
    const user = `fe_${suffix}`;
    await prisma.user.create({ data: { username: user, passwordHash: await hashPassword("clave-segura-123"), tenantId: t.id } });
    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { username: user, password: "clave-segura-123" }, remoteAddress: "10.98.0.1" });
    const headers = { cookie: `${login.cookies[0]!.name}=${login.cookies[0]!.value}` };
    for (const q of ["from=2026-02-30", "from=0001-01-01&to=9999-12-31", "to=1999-12-31", "from=2101-01-01"]) {
      const r = await app.inject({ method: "GET", url: `/expenses?${q}`, headers });
      expect(r.statusCode, q).toBe(400);
      expect(r.json<{ error: string }>().error).toMatch(/Fecha no válida/);
    }
    const nul = await app.inject({ method: "GET", url: "/orders?q=%00", headers });
    expect(nul.statusCode).toBe(400);
    expect(nul.json<{ error: string }>().error).toContain("caracteres no permitidos");
    expect((await app.inject({ method: "GET", url: "/expenses?from=2026-12-01&to=2026-12-31", headers })).statusCode).toBe(200);
  });
});
