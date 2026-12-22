import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { deviceLabel } from "./auth/device.js";
import { createSession, readSession, SESSION_COOKIE } from "./auth/session.js";
import { openSession } from "./auth/sessions.js";

const prisma = new PrismaClient();
const SECRET = "d".repeat(40);
const suffix = Date.now().toString(36);
const PASSWORD = "clave-segura-123";
let app: FastifyInstance;
let n = 0;

const UA = {
  android: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
};

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: SECRET, NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function newUser() {
  const tenant = await prisma.tenant.create({ data: { name: `Sesiones ${suffix}-${++n}` } });
  const username = `ses_${suffix}_${n}`;
  const user = await prisma.user.create({ data: { tenantId: tenant.id, username, passwordHash: await hashPassword(PASSWORD) } });
  return { user, username };
}

/** Inicia sesión desde un «dispositivo» (user-agent e IP propios) y devuelve cómo llamar a la API con esa cookie. */
async function device(username: string, ua: string) {
  const remoteAddress = `10.88.${++n % 250}.${n % 250}`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: PASSWORD }, headers: { "user-agent": ua }, remoteAddress });
  expect(r.statusCode).toBe(200);
  const cookie = `${SESSION_COOKIE}=${r.cookies[0]!.value}`;
  const call = (method: "GET" | "POST" | "DELETE", url: string, payload?: object) => app.inject({ method, url, payload, headers: { cookie, "user-agent": ua }, remoteAddress });
  return { cookie, call, sid: readSession(r.cookies[0]!.value, SECRET)!.sid! };
}

describe("resumen del dispositivo", () => {
  it("navegador y sistema, sin guardar el user-agent completo", () => {
    expect(deviceLabel(UA.android)).toBe("Chrome en Android");
    expect(deviceLabel(UA.iphone)).toBe("Safari en iPhone");
    expect(deviceLabel(UA.windows)).toBe("Edge en Windows");
    expect(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Gecko/20100101 Firefox/132.0")).toBe("Firefox en Mac");
    expect(deviceLabel("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) CriOS/131.0 Mobile Safari/604.1")).toBe("Chrome en iPad");
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 13) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36")).toBe("Samsung Internet en Android");
    expect(deviceLabel("Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36 OPR/115.0")).toBe("Opera en Linux");
    expect(deviceLabel("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131.0 Safari/537.36")).toBe("Chrome en ChromeOS");
    expect(deviceLabel("curl/8.4.0")).toBe("Dispositivo desconocido");
    expect(deviceLabel(undefined)).toBe("Dispositivo desconocido");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0)")).toBe("Windows");
  });

  it("el token rechaza una sesión que no es texto", () => {
    const forged = createSession({ uid: "u", tid: "t", sv: 0, sid: 5 as unknown as string }, SECRET);
    expect(readSession(forged, SECRET)).toBeNull();
  });
});

describe("sesiones por dispositivo (#29)", () => {
  it("cada inicio de sesión aparece en la lista con su dispositivo; el actual va marcado", async () => {
    const { username } = await newUser();
    const phone = await device(username, UA.android);
    const pc = await device(username, UA.windows);
    const list = (await phone.call("GET", "/auth/sessions")).json<{ id: string; device: string; current: boolean }[]>();
    expect(list.map((x) => x.device).sort()).toEqual(["Chrome en Android", "Edge en Windows"]);
    expect(list.find((x) => x.current)!.id).toBe(phone.sid);
    expect(((await pc.call("GET", "/auth/sessions")).json<{ current: boolean; id: string }[]>()).find((x) => x.current)!.id).toBe(pc.sid);
    expect((await app.inject({ method: "GET", url: "/auth/sessions" })).statusCode).toBe(401);
  });

  it("cerrar la sesión de otro dispositivo lo saca del portal; este sigue dentro", async () => {
    const { username } = await newUser();
    const phone = await device(username, UA.android);
    const lost = await device(username, UA.iphone);
    expect((await phone.call("DELETE", `/auth/sessions/${lost.sid}`)).statusCode).toBe(204);
    expect((await lost.call("GET", "/auth/me")).statusCode).toBe(401);
    expect((await phone.call("GET", "/auth/me")).statusCode).toBe(200);
    expect((await phone.call("GET", "/auth/sessions")).json()).toHaveLength(1);
    // Ya cerrada, o que no existe: 404.
    expect((await phone.call("DELETE", `/auth/sessions/${lost.sid}`)).statusCode).toBe(404);
    expect((await phone.call("DELETE", "/auth/sessions/no-existe")).statusCode).toBe(404);
  });

  it("no se puede cerrar ni usar la sesión de otro usuario", async () => {
    const a = await newUser();
    const b = await newUser();
    const da = await device(a.username, UA.android);
    const db = await device(b.username, UA.android);
    expect((await da.call("DELETE", `/auth/sessions/${db.sid}`)).statusCode).toBe(404);
    expect((await db.call("GET", "/auth/me")).statusCode).toBe(200);
    // Un token bien firmado que apunta a la sesión de otro usuario no sirve.
    const mixed = createSession({ uid: a.user.id, tid: a.user.tenantId, sv: 0, sid: db.sid }, SECRET);
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${mixed}` } })).statusCode).toBe(401);
  });

  it("«Cerrar sesión» invalida el token en el servidor: una copia de la cookie ya no sirve", async () => {
    const { username } = await newUser();
    const d = await device(username, UA.android);
    const copy = d.cookie;
    expect((await d.call("POST", "/auth/logout")).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/orders", headers: { cookie: copy } })).statusCode).toBe(401);
  });

  it("cerrar la propia sesión desde la lista borra la cookie", async () => {
    const { username } = await newUser();
    const d = await device(username, UA.android);
    const r = await d.call("DELETE", `/auth/sessions/${d.sid}`);
    expect(r.statusCode).toBe(204);
    expect(r.cookies.find((c) => c.name === SESSION_COOKIE)?.value).toBe("");
    expect((await d.call("GET", "/auth/me")).statusCode).toBe(401);
  });

  it("cerrar en todos los dispositivos los cierra todos", async () => {
    const { username } = await newUser();
    const a = await device(username, UA.android);
    const b = await device(username, UA.windows);
    expect((await a.call("POST", "/auth/logout-all")).statusCode).toBe(200);
    expect((await a.call("GET", "/auth/me")).statusCode).toBe(401);
    expect((await b.call("GET", "/auth/me")).statusCode).toBe(401);
    const again = await device(username, UA.android);
    expect((await again.call("GET", "/auth/sessions")).json()).toHaveLength(1);
  });

  it("cambiar la contraseña cierra los demás dispositivos y deja este", async () => {
    const { username } = await newUser();
    const here = await device(username, UA.android);
    const other = await device(username, UA.windows);
    const r = await here.call("POST", "/auth/password", { current: PASSWORD, next: "otra frase bastante larga 2026" });
    expect(r.statusCode).toBe(200);
    const cookie = `${SESSION_COOKIE}=${r.cookies.find((c) => c.name === SESSION_COOKIE)!.value}`;
    expect(readSession(r.cookies[0]!.value, SECRET)!.sid).toBe(here.sid);
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } })).statusCode).toBe(200);
    expect((await other.call("GET", "/auth/me")).statusCode).toBe(401);
    const list = (await app.inject({ method: "GET", url: "/auth/sessions", headers: { cookie } })).json<{ id: string }[]>();
    expect(list.map((x) => x.id)).toEqual([here.sid]);
  });

  it("un token de antes (sin sesión) sigue valiendo y /auth/me lo cambia por uno con sesión", async () => {
    const { user } = await newUser();
    const legacy = createSession({ uid: user.id, tid: user.tenantId, sv: user.sessionVersion }, SECRET);
    const headers = { cookie: `${SESSION_COOKIE}=${legacy}`, "user-agent": UA.iphone };
    expect((await app.inject({ method: "GET", url: "/orders", headers })).statusCode).toBe(200);
    const me = await app.inject({ method: "GET", url: "/auth/me", headers });
    expect(me.statusCode).toBe(200);
    const fresh = me.cookies.find((c) => c.name === SESSION_COOKIE)!.value;
    const sid = readSession(fresh, SECRET)!.sid;
    expect(sid).toBeTruthy();
    const list = (await app.inject({ method: "GET", url: "/auth/sessions", headers: { cookie: `${SESSION_COOKIE}=${fresh}` } })).json<{ id: string; device: string; current: boolean }[]>();
    expect(list).toEqual([expect.objectContaining({ id: sid, device: "Safari en iPhone", current: true })]);
  });

  it("anota cuándo se usó por última vez (sin escribir en cada petición) y renueva el vencimiento", async () => {
    const { user, username } = await newUser();
    const d = await device(username, UA.android);
    const before = await prisma.userSession.findUniqueOrThrow({ where: { id: d.sid } });
    await d.call("GET", "/orders");
    expect((await prisma.userSession.findUniqueOrThrow({ where: { id: d.sid } })).lastSeenAt).toEqual(before.lastSeenAt);
    const hourAgo = new Date(Date.now() - 3_600_000);
    await prisma.userSession.update({ where: { id: d.sid }, data: { lastSeenAt: hourAgo } });
    await d.call("GET", "/orders");
    expect((await prisma.userSession.findUniqueOrThrow({ where: { id: d.sid } })).lastSeenAt.getTime()).toBeGreaterThan(hourAgo.getTime());

    // Un token de hace tres días con sesión: /auth/me lo renueva y alarga el vencimiento de la sesión.
    const old = createSession({ uid: user.id, tid: user.tenantId, sv: 0, sid: d.sid }, SECRET, Date.now() - 3 * 86_400_000);
    await prisma.userSession.update({ where: { id: d.sid }, data: { expiresAt: new Date(Date.now() + 86_400_000) } });
    const me = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${old}` } });
    expect(me.cookies.find((c) => c.name === SESSION_COOKIE)).toBeTruthy();
    expect((await prisma.userSession.findUniqueOrThrow({ where: { id: d.sid } })).expiresAt.getTime()).toBeGreaterThan(Date.now() + 13 * 86_400_000);
  });

  it("al iniciar sesión se borran las sesiones cerradas o vencidas hace más de 30 días", async () => {
    const { user } = await newUser();
    const long = new Date(Date.now() - 40 * 86_400_000);
    await prisma.userSession.createMany({
      data: [
        { userId: user.id, device: "viejo cerrado", expiresAt: new Date(), revokedAt: long },
        { userId: user.id, device: "viejo vencido", expiresAt: long },
        { userId: user.id, device: "cerrado ayer", expiresAt: new Date(), revokedAt: new Date(Date.now() - 86_400_000) },
      ],
    });
    await openSession(prisma, user.id, UA.android);
    const left = await prisma.userSession.findMany({ where: { userId: user.id }, select: { device: true } });
    expect(left.map((x) => x.device).sort()).toEqual(["Chrome en Android", "cerrado ayer"]);
  });
});
