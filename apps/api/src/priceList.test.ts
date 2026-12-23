import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, type UserRole } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { DEFAULT_PRICE_LIST } from "./domain/priceList.js";
import { adjustedPrice, createPriceItem, listPriceItems } from "./services/priceList.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let app: FastifyInstance;
let n = 0;
const newTenant = async () => (await prisma.tenant.create({ data: { name: `Precios ${suffix}-${++n}` } })).id;

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: "s".repeat(40), NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function login(role: UserRole = "OWNER", tenantId?: string) {
  const tid = tenantId ?? (await newTenant());
  const username = `precios_${suffix}_${++n}`;
  await prisma.user.create({ data: { tenantId: tid, username, role, passwordHash: await hashPassword("clave-segura-123") } });
  const remoteAddress = `10.88.${n % 250}.${(n >> 8) + 1}`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: "clave-segura-123" }, remoteAddress });
  const cookie = `${r.cookies[0]!.name}=${r.cookies[0]!.value}`;
  const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as object, headers: { cookie }, remoteAddress });
  return { tenantId: tid, call };
}

type Item = { id: string; device: string; service: string; price: number; depositPct: number | null };

describe("lista de precios", () => {
  it("la lista inicial es la del PDF de Cetronik, sin televisores", () => {
    expect(DEFAULT_PRICE_LIST).toHaveLength(19);
    const fan = DEFAULT_PRICE_LIST.find((p) => p.device === "Ventilador" && p.service === "Mantenimiento y limpieza");
    expect(fan?.price).toBe(50_000);
    expect(DEFAULT_PRICE_LIST.find((p) => p.device === "Horno microondas")?.depositPct).toBe(50);
    expect(DEFAULT_PRICE_LIST.some((p) => p.device === "Televisor")).toBe(false);
    // Sin repetidos: equipo + arreglo es único.
    expect(new Set(DEFAULT_PRICE_LIST.map((p) => `${p.device}|${p.service}`)).size).toBe(19);
  });

  it("se carga una sola vez, aunque la pidan dos pantallas a la vez, y respeta si el dueño la vacía", async () => {
    const tid = await newTenant();
    const [a, b] = await Promise.all([listPriceItems(prisma, tid), listPriceItems(prisma, tid)]);
    expect(a).toHaveLength(19);
    expect(b).toHaveLength(19);
    expect(await prisma.priceItem.count({ where: { tenantId: tid } })).toBe(19);
    expect(a.map((i) => i.service).slice(0, 2)).toEqual(["Arreglo pequeño de pedestal", "Arreglo grande de pedestal"]);
    await prisma.priceItem.deleteMany({ where: { tenantId: tid } });
    expect(await listPriceItems(prisma, tid)).toHaveLength(0);
  });

  it("redondea los ajustes a los mil pesos", () => {
    expect(adjustedPrice(50_000, 10)).toBe(55_000);
    expect(adjustedPrice(70_000, 8)).toBe(76_000); // 75.600 → 76.000
    expect(adjustedPrice(30_000, -5)).toBe(29_000); // 28.500 → 29.000
    expect(adjustedPrice(1_000, -90)).toBe(0);
  });

  it("un arreglo nuevo queda al final de su equipo, con el nombre del equipo como ya está", async () => {
    const tid = await newTenant();
    const item = await createPriceItem(prisma, tid, { device: "  ventilador ", service: "Cambio de aspas", price: 25_000 });
    expect(item.device).toBe("Ventilador");
    const list = await listPriceItems(prisma, tid);
    const fans = list.filter((i) => i.device === "Ventilador").map((i) => i.service);
    expect(fans.at(-1)).toBe("Cambio de aspas");
    // Va justo después de los ventiladores, antes del microondas.
    const idx = list.findIndex((i) => i.service === "Cambio de aspas");
    expect(list[idx + 1]?.device).toBe("Horno microondas");
    // Un equipo que no estaba queda al final de todo.
    await createPriceItem(prisma, tid, { device: "Plancha de ropa", service: "Reparación", price: 35_000, depositPct: null });
    expect((await listPriceItems(prisma, tid)).at(-1)?.device).toBe("Plancha de ropa");
  });

  it("rutas: todos la ven; solo el dueño la cambia", async () => {
    expect((await app.inject({ method: "GET", url: "/price-list" })).statusCode).toBe(401);
    const owner = await login("OWNER");
    const list = (await owner.call("GET", "/price-list")).json<Item[]>();
    expect(list).toHaveLength(19);

    for (const role of ["OPERATOR", "VIEWER"] as const) {
      const other = await login(role, owner.tenantId);
      expect((await other.call("GET", "/price-list")).json<Item[]>()).toHaveLength(19);
      const denied = await other.call("PATCH", `/price-list/${list[0]!.id}`, { price: 1 });
      expect(denied.statusCode, role).toBe(403);
      expect((await other.call("POST", "/price-list", { device: "X", service: "Y", price: 1 })).statusCode, role).toBe(403);
      expect((await other.call("DELETE", `/price-list/${list[0]!.id}`)).statusCode, role).toBe(403);
      expect((await other.call("POST", "/price-list/adjust", { percent: 10 })).statusCode, role).toBe(403);
    }
  });

  it("rutas: agregar, cambiar, borrar y subir precios", async () => {
    const { call } = await login();
    const list = (await call("GET", "/price-list")).json<Item[]>();
    const fan = list.find((i) => i.service === "Mantenimiento y limpieza")!;

    // Cambiar el precio (el precio sube con los años).
    const changed = await call("PATCH", `/price-list/${fan.id}`, { price: 60_000 });
    expect(changed.statusCode).toBe(200);
    expect(changed.json<Item>().price).toBe(60_000);
    // Abono: de 1 a 100 %, o sin abono.
    expect((await call("PATCH", `/price-list/${fan.id}`, { depositPct: 150 })).statusCode).toBe(400);
    expect((await call("PATCH", `/price-list/${fan.id}`, { depositPct: 50 })).json<Item>().depositPct).toBe(50);
    expect((await call("PATCH", `/price-list/${fan.id}`, { depositPct: null })).json<Item>().depositPct).toBeNull();
    expect((await call("PATCH", `/price-list/${fan.id}`, {})).statusCode).toBe(400);
    expect((await call("PATCH", `/price-list/${fan.id}`, { price: -1 })).statusCode).toBe(400);
    // No se repite un arreglo en el mismo equipo (sin importar mayúsculas).
    const dup = await call("POST", "/price-list", { device: "Ventilador", service: "mantenimiento Y limpieza", price: 1 });
    expect(dup.statusCode).toBe(400);
    expect(dup.json<{ error: string }>().error).toContain("ya está en la lista");
    expect((await call("PATCH", `/price-list/${fan.id}`, { service: "Cambio de cuello" })).statusCode).toBe(400);

    // Agregar y borrar.
    const added = await call("POST", "/price-list", { device: "Licuadora", service: "Cambio de vaso", price: 35_000 });
    expect(added.statusCode).toBe(201);
    const id = added.json<Item>().id;
    expect((await call("DELETE", `/price-list/${id}`)).statusCode).toBe(204);
    expect((await call("DELETE", `/price-list/${id}`)).statusCode).toBe(404);
    expect((await call("PATCH", `/price-list/${id}`, { price: 1 })).statusCode).toBe(404);
    expect((await call("POST", "/price-list", { device: "", service: "x", price: 1 })).statusCode).toBe(400);

    // Subir 10 % solo los ventiladores; después bajar 10 % todo.
    const before = (await call("GET", "/price-list")).json<Item[]>();
    const up = await call("POST", "/price-list/adjust", { percent: 10, device: "Ventilador" });
    expect(up.statusCode).toBe(200);
    const after = up.json<Item[]>();
    for (const b of before) {
      const a = after.find((x) => x.id === b.id)!;
      expect(a.price).toBe(b.device === "Ventilador" ? adjustedPrice(b.price, 10) : b.price);
    }
    expect((await call("POST", "/price-list/adjust", { percent: 0 })).statusCode).toBe(400);
    expect((await call("POST", "/price-list/adjust", { percent: 10, device: "Nevera" })).statusCode).toBe(400);
    const down = (await call("POST", "/price-list/adjust", { percent: -10 })).json<Item[]>();
    expect(down.find((x) => x.service === "Cambio de acople (Imusa gris)")?.price).toBe(18_000);
  });

  it("un negocio no ve ni cambia la lista de otro", async () => {
    const a = await login();
    const b = await login();
    const itemA = (await a.call("GET", "/price-list")).json<Item[]>()[0]!;
    expect((await b.call("PATCH", `/price-list/${itemA.id}`, { price: 1 })).statusCode).toBe(404);
    expect((await b.call("DELETE", `/price-list/${itemA.id}`)).statusCode).toBe(404);
    expect((await a.call("GET", "/price-list")).json<Item[]>()[0]!.price).toBe(itemA.price);
  });
});
