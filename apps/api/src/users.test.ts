import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, type UserRole } from "@prisma/client";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { forbiddenReason } from "./auth/roles.js";
import { SESSION_COOKIE } from "./auth/session.js";
import { createOrder } from "./services/orders.js";
import { createProduct } from "./services/store.js";
import { updateUser } from "./services/users.js";

const prisma = new PrismaClient();
const SECRET = "u".repeat(40);
const suffix = Date.now().toString(36);
const PASSWORD = "frase larga del dueño 2026";
let app: FastifyInstance;
let n = 0;

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: SECRET, NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

type Call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) => Promise<LightMyRequestResponse>;

async function login(username: string, password: string) {
  const remoteAddress = `10.77.${++n % 250}.${n % 250}`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password }, remoteAddress });
  const cookie = r.cookies.find((c) => c.name === SESSION_COOKIE);
  const call: Call = (method, url, payload) => app.inject({ method, url, payload, headers: { cookie: `${SESSION_COOKIE}=${cookie?.value ?? ""}` }, remoteAddress });
  return { r, call };
}

/** Un negocio nuevo con su dueño ya dentro del portal. */
async function business() {
  const tenant = await prisma.tenant.create({ data: { name: `Roles ${suffix}-${++n}` } });
  const username = `dueno_${suffix}_${n}`;
  const owner = await prisma.user.create({ data: { tenantId: tenant.id, username, name: "Ana Dueña", passwordHash: await hashPassword(PASSWORD) } });
  const { call } = await login(username, PASSWORD);
  return { tenant, owner, call };
}

/** El dueño crea a alguien y esa persona inicia sesión. */
async function member(owner: Call, role: UserRole, name: string) {
  const username = `${role.toLowerCase()}_${suffix}_${++n}`;
  const password = `clave de ${name.toLowerCase()} 2026`;
  const r = await owner("POST", "/users", { username, name, role, password });
  expect(r.statusCode, r.body).toBe(201);
  const { call } = await login(username, password);
  return { id: r.json<{ id: string }>().id, username, password, call };
}

describe("qué puede hacer cada rol", () => {
  it("el dueño puede todo", () => {
    for (const route of ["/dashboard", "/expenses/:id", "/users", "/store/report/export", "/orders/:id"]) {
      expect(forbiddenReason("OWNER", "DELETE", route)).toBeNull();
    }
  });
  it("el operador no ve la contabilidad, los gastos, el cierre del Almacén ni los usuarios", () => {
    for (const route of ["/dashboard", "/dashboard/export", "/expenses", "/expenses/:id", "/store/report", "/store/report/export", "/users", "/users/:id/password"]) {
      expect(forbiddenReason("OPERATOR", "GET", route), route).toMatch(/dueño/);
    }
    for (const [method, route] of [["GET", "/orders"], ["PATCH", "/orders/:id"], ["POST", "/store/sales"], ["POST", "/reminders/:id/complete"], ["GET", "/store/products"]] as const) {
      expect(forbiddenReason("OPERATOR", method, route), route).toBeNull();
    }
    // Un parecido no engaña: /dashboards no es /dashboard (y no existe: responde su 404).
    expect(forbiddenReason("OPERATOR", "GET", "/dashboards")).toBeNull();
    expect(forbiddenReason("OPERATOR", "GET", undefined)).toBeNull();
  });
  it("solo lectura: ve lo del operador, no cambia nada salvo su propia cuenta", () => {
    expect(forbiddenReason("VIEWER", "GET", "/orders/:id")).toBeNull();
    expect(forbiddenReason("VIEWER", "HEAD", "/orders")).toBeNull();
    expect(forbiddenReason("VIEWER", "GET", "/dashboard")).toMatch(/dueño/);
    for (const [method, route] of [["POST", "/store/sales"], ["PATCH", "/orders/:id"], ["DELETE", "/photos/:id"], ["POST", "/conversations/:id/messages"]] as const) {
      expect(forbiddenReason("VIEWER", method, route), route).toMatch(/solo lectura/);
    }
    for (const route of ["/auth/password", "/auth/logout", "/auth/logout-all", "/auth/sessions/:id"]) expect(forbiddenReason("VIEWER", "POST", route)).toBeNull();
  });
});

describe("usuarios del negocio (#30)", () => {
  it("dos personas con usuarios distintos: cada acción queda a nombre de quien la hizo", async () => {
    const { tenant, call: owner } = await business();
    const daniel = await member(owner, "OPERATOR", "Daniel");
    const order = await createOrder(prisma, { tenantId: tenant.id, customer: { fullName: "Cliente De Prueba", phone: "3005550101" }, device: { type: "Licuadora", fault: "No prende" } });

    const tomorrow = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    expect((await daniel.call("PATCH", `/orders/${order.id}/needed-by`, { neededBy: tomorrow })).statusCode).toBe(200);
    expect((await owner("PATCH", `/orders/${order.id}`, { fault: "No prende ni con golpes" })).statusCode).toBe(200);

    const detail = (await owner("GET", `/orders/${order.id}`)).json<{ events: { type: string; actor: { name: string | null } | null }[] }>();
    const by = Object.fromEntries(detail.events.map((e) => [e.type, e.actor?.name ?? null]));
    expect(by).toMatchObject({ URGENCY_CHANGE: "Daniel", EDITED: "Ana Dueña" });
    // Lo que se hace sin sesión (crear la orden desde el servicio) no tiene usuario del portal.
    const created = detail.events.find((e) => e.type === "CREATED");
    expect(created).toBeDefined();
    expect(created!.actor).toBeNull();

    // En el Almacén: quién registró, vendió y anuló.
    const p = await createProduct(prisma, tenant.id, { name: "Cable", price: 10_000, cost: 4_000, stock: 5 });
    const sale = await daniel.call("POST", "/store/sales", { items: [{ productId: p.id, quantity: 1 }] });
    expect(sale.statusCode).toBe(201);
    const saleId = sale.json<{ id: string }>().id;
    expect((await owner("POST", `/store/sales/${saleId}/void`, { reason: "Se equivocó de producto" })).statusCode).toBe(200);
    const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10); // el día en Colombia, como lo filtra la API
    const sales = (await owner("GET", `/store/sales?from=${today}&to=${today}`)).json<{ id: string; soldBy: { name: string }; voidedBy: { name: string } }[]>();
    expect(sales.find((s) => s.id === saleId)).toMatchObject({ soldBy: { name: "Daniel" }, voidedBy: { name: "Ana Dueña" } });
    const moves = (await daniel.call("GET", `/store/products/${p.id}/movements`)).json<{ kind: string; actor: { name: string } | null }[]>();
    expect(moves.find((m) => m.kind === "SALE")?.actor?.name).toBe("Daniel");
    expect(moves.find((m) => m.kind === "VOID")?.actor?.name).toBe("Ana Dueña");
  });

  it("un mensaje escrito a un cliente desde el portal queda a nombre de quien lo mandó (R11)", async () => {
    const { tenant, call: owner } = await business();
    const daniel = await member(owner, "OPERATOR", "Daniel");
    const conv = await prisma.conversation.create({ data: { tenantId: tenant.id, phone: `+57300${String(++n).padStart(7, "0")}` } });
    expect((await daniel.call("POST", `/conversations/${conv.id}/messages`, { text: "Hola, su equipo está listo" })).statusCode).toBe(201);
    expect((await owner("POST", `/conversations/${conv.id}/messages`, { text: "Le esperamos" })).statusCode).toBe(201);
    const thread = (await owner("GET", `/conversations/${conv.id}`)).json<{ messages: { text: string; by: string | null }[] }>();
    expect(thread.messages.map((m) => [m.text, m.by])).toEqual([
      ["Hola, su equipo está listo", "Daniel"],
      ["Le esperamos", "Ana Dueña"],
    ]);
  });

  it("el operador trabaja el día a día pero no ve el dinero del negocio ni los usuarios", async () => {
    const { call: owner } = await business();
    const op = await member(owner, "OPERATOR", "Daniel");
    expect((await op.call("GET", "/orders")).statusCode).toBe(200);
    expect((await op.call("GET", "/store/products")).statusCode).toBe(200);
    for (const url of ["/dashboard", "/expenses", "/store/report", "/users"]) {
      const r = await op.call("GET", url);
      expect(r.statusCode, url).toBe(403);
      expect(r.json<{ error: string }>().error).toMatch(/dueño/);
    }
    expect((await op.call("POST", "/expenses", { amount: 1000, category: "OTHER", description: "x" })).statusCode).toBe(403);
    expect((await op.call("POST", "/users", { username: "colado", name: "Colado", role: "OWNER", password: "una clave muy larga 1" })).statusCode).toBe(403);
    const me = (await op.call("GET", "/auth/me")).json<{ role: string; name: string }>();
    expect(me).toMatchObject({ role: "OPERATOR", name: "Daniel" });
  });

  it("solo lectura ve pero no cambia; su contraseña sí la cambia", async () => {
    const { tenant, call: owner } = await business();
    const viewer = await member(owner, "VIEWER", "Contadora");
    const order = await createOrder(prisma, { tenantId: tenant.id, customer: { fullName: "Otra Cliente Prueba", phone: "3005550102" }, device: { type: "Nevera", fault: "No enfría" } });
    expect((await viewer.call("GET", `/orders/${order.id}`)).statusCode).toBe(200);
    const r = await viewer.call("PATCH", `/orders/${order.id}`, { fault: "Otra" });
    expect(r.statusCode).toBe(403);
    expect(r.json<{ error: string }>().error).toMatch(/solo lectura/);
    expect((await viewer.call("POST", "/auth/password", { current: viewer.password, next: "contadora nueva frase 2027" })).statusCode).toBe(200);
  });

  it("cambiar el rol aplica de inmediato, sin volver a entrar", async () => {
    const { tenant, call: owner } = await business();
    const op = await member(owner, "OPERATOR", "Daniel");
    const p = await createProduct(prisma, tenant.id, { name: "Pilas", price: 5_000, cost: 2_000, stock: 3 });
    expect((await owner("PATCH", `/users/${op.id}`, { role: "VIEWER" })).statusCode).toBe(200);
    expect((await op.call("POST", "/store/sales", { items: [{ productId: p.id, quantity: 1 }] })).statusCode).toBe(403);
    expect((await owner("PATCH", `/users/${op.id}`, { role: "OWNER" })).statusCode).toBe(200);
    expect((await op.call("GET", "/dashboard")).statusCode).toBe(200);
  });

  it("desactivar saca a la persona de inmediato y no la deja volver a entrar", async () => {
    const { call: owner } = await business();
    const op = await member(owner, "OPERATOR", "Daniel");
    const off = await owner("PATCH", `/users/${op.id}`, { active: false });
    expect(off.json()).toMatchObject({ active: false });
    expect((await op.call("GET", "/orders")).statusCode).toBe(401);
    const again = await login(op.username, op.password);
    expect(again.r.statusCode).toBe(403);
    expect(again.r.json<{ error: string }>().error).toMatch(/desactivado/);
    // Con la contraseña equivocada no se revela que existe y está desactivado.
    expect((await login(op.username, "otra clave cualquiera")).r.statusCode).toBe(401);
    // Reactivado, vuelve a entrar.
    expect((await owner("PATCH", `/users/${op.id}`, { active: true })).statusCode).toBe(200);
    expect((await login(op.username, op.password)).r.statusCode).toBe(200);
  });

  it("el dueño le pone una contraseña nueva a quien la olvidó: sus sesiones se cierran", async () => {
    const { call: owner } = await business();
    const op = await member(owner, "OPERATOR", "Daniel");
    expect((await owner("POST", `/users/${op.id}/password`, { password: "123" })).statusCode).toBe(400);
    expect((await owner("POST", `/users/${op.id}/password`, { password: "la nueva de daniel 2026" })).statusCode).toBe(204);
    expect((await op.call("GET", "/orders")).statusCode).toBe(401);
    expect((await login(op.username, op.password)).r.statusCode).toBe(401);
    expect((await login(op.username, "la nueva de daniel 2026")).r.statusCode).toBe(200);
  });

  it("nadie se cambia el rol ni se desactiva a sí mismo", async () => {
    const { owner, call } = await business();
    for (const body of [{ role: "OPERATOR" }, { active: false }]) {
      const r = await call("PATCH", `/users/${owner.id}`, body);
      expect(r.statusCode).toBe(400);
      expect(r.json<{ error: string }>().error).toMatch(/Cuenta/);
    }
    expect((await call("POST", `/users/${owner.id}/password`, { password: "una clave cualquiera larga" })).statusCode).toBe(400);
  });

  it("siempre queda al menos un dueño activo", async () => {
    const { tenant, owner } = await business();
    const other = await prisma.user.create({ data: { tenantId: tenant.id, username: `otro_${suffix}_${++n}`, role: "OPERATOR", passwordHash: "x" } });
    // Aunque el que pide el cambio no fuera dueño (p. ej. dos dueños quitándose el rol a la vez), el último no se pierde.
    await expect(updateUser(prisma, tenant.id, other.id, owner.id, { role: "VIEWER" })).rejects.toThrow(/al menos un dueño/);
    await expect(updateUser(prisma, tenant.id, other.id, owner.id, { active: false })).rejects.toThrow(/al menos un dueño/);
    expect(await updateUser(prisma, tenant.id, other.id, owner.id, { name: "Ana" })).toMatchObject({ name: "Ana", role: "OWNER" });
  });

  it("valida usuario, nombre y contraseña; el usuario no se repite", async () => {
    const { call: owner } = await business();
    const base = { username: `valido_${suffix}_${++n}`, name: "Persona", role: "OPERATOR", password: "una clave bien larga 2026" };
    for (const bad of [{ username: "Con Espacio" }, { username: "ab" }, { name: "   " }, { password: "corta" }, { role: "ADMIN" }]) {
      expect((await owner("POST", "/users", { ...base, ...bad })).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await owner("POST", "/users", { ...base, extra: 1 })).statusCode).toBe(400);
    expect((await owner("POST", "/users", base)).statusCode).toBe(201);
    const dup = await owner("POST", "/users", { ...base, username: base.username.toUpperCase() });
    expect(dup.statusCode).toBe(400);
    expect(dup.json<{ error: string }>().error).toMatch(/ya existe/);
    expect((await owner("PATCH", "/users/no-existe", { name: "x" })).statusCode).toBe(404);
    expect((await owner("PATCH", "/users/no-existe", {})).statusCode).toBe(400);
  });

  it("lista los usuarios del negocio, sin los de otros", async () => {
    const a = await business();
    const b = await business();
    const op = await member(a.call, "OPERATOR", "Daniel");
    const list = (await a.call("GET", "/users")).json<{ id: string; name: string; role: string; active: boolean; lastSeenAt: string | null }[]>();
    expect(list.map((u) => u.name).sort()).toEqual(["Ana Dueña", "Daniel"]);
    expect(list.find((u) => u.id === op.id)?.lastSeenAt).toBeTruthy();
    expect(JSON.stringify(list)).not.toMatch(/passwordHash|sessionVersion/);
    // El dueño de otro negocio no ve ni toca a los de este.
    expect((await b.call("GET", "/users")).json()).toHaveLength(1);
    expect((await b.call("PATCH", `/users/${op.id}`, { active: false })).statusCode).toBe(404);
    expect((await b.call("POST", `/users/${op.id}/password`, { password: "una clave cualquiera larga" })).statusCode).toBe(404);
  });
});
