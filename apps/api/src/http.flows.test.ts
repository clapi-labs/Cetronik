import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { createSession, SESSION_COOKIE } from "./auth/session.js";
import { changeStatus, createOrder } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";
import { recordMessage } from "./services/conversations.js";

const prisma = new PrismaClient();
const SECRET = "k".repeat(40);
const suffix = Date.now().toString(36);
let app: FastifyInstance;
let ipCounter = 0;

interface Biz {
  tenantId: string;
  user: string;
  cookie: string;
  ip: string;
}
const PASS = "clave-segura-123";
const customer = { fullName: "Camila Andrea Ruiz", phone: "3002000001" };
const dev = (type = "Lavadora") => ({ type, brand: "Samsung", fault: "No centrifuga" });
const dayFromNow = (n: number) => new Date(Date.now() - 5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

/** Cada negocio inicia sesión desde una IP distinta: el límite de intentos es por IP. */
async function biz(label: string): Promise<Biz> {
  const tenantId = (await prisma.tenant.create({ data: { name: `http-${label}-${suffix}` } })).id;
  const user = `${label}_${suffix}`;
  await prisma.user.create({ data: { username: user, passwordHash: await hashPassword(PASS), tenantId } });
  const ip = `10.9.${++ipCounter}.1`;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: user, password: PASS }, remoteAddress: ip });
  return { tenantId, user, cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}`, ip };
}
const call = (b: Biz | null, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) =>
  app.inject({ method, url, payload: payload as never, headers: b ? { cookie: b.cookie } : {}, remoteAddress: b?.ip ?? `10.6.${++ipCounter}.1` });

beforeAll(async () => {
  app = await buildApp(prisma, { SESSION_SECRET: SECRET, NODE_ENV: "test" });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("autenticación: variantes", () => {
  const login = (payload: unknown) => app.inject({ method: "POST", url: "/auth/login", payload: payload as never, remoteAddress: `10.8.${++ipCounter}.1` });

  it.each([
    ["sin cuerpo", undefined],
    ["cuerpo vacío", {}],
    ["sin clave", { username: "x" }],
    ["sin usuario", { password: "x" }],
    ["usuario vacío", { username: "", password: "x" }],
    ["clave vacía", { username: "x", password: "" }],
    ["tipos incorrectos", { username: 5, password: ["a"] }],
    ["usuario enorme", { username: "u".repeat(65), password: "x" }],
    ["clave enorme", { username: "u", password: "p".repeat(201) }],
  ])("login con %s → 400 sin cookie", async (_n, payload) => {
    const r = await login(payload);
    expect(r.statusCode).toBe(400);
    expect(r.cookies).toHaveLength(0);
  });

  it("login exitoso no revela el hash ni datos internos", async () => {
    const b = await biz("auth1");
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: b.user, password: PASS }, remoteAddress: `10.8.${++ipCounter}.1` });
    expect(r.statusCode).toBe(200);
    expect(JSON.stringify(r.json())).not.toMatch(/hash|scrypt|password/i);
  });

  it("el usuario distingue mayúsculas de la clave pero no filtra si existe", async () => {
    const b = await biz("auth2");
    const bad = await login({ username: b.user, password: PASS.toUpperCase() });
    const none = await login({ username: "nadie_" + suffix, password: PASS });
    expect([bad.statusCode, none.statusCode]).toEqual([401, 401]);
    expect(bad.json()).toEqual(none.json());
  });

  it("/auth/me devuelve usuario y negocio; sin sesión 401", async () => {
    const b = await biz("auth3");
    const r = await call(b, "GET", "/auth/me");
    expect(r.json()).toMatchObject({ username: b.user });
    expect((await call(null, "GET", "/auth/me")).statusCode).toBe(401);
  });

  it("cerrar sesión borra la cookie", async () => {
    const b = await biz("auth4");
    const r = await call(b, "POST", "/auth/logout");
    expect(r.statusCode).toBe(200);
    const set = r.cookies.find((c) => c.name === SESSION_COOKIE);
    expect(set?.value === "" || (set?.expires && set.expires.getTime() < Date.now()) || set?.maxAge === 0).toBeTruthy();
  });

  it("cerrar sesión en todos los dispositivos invalida las cookies ya emitidas", async () => {
    const b = await biz("auth7");
    const otherDevice = await app.inject({ method: "POST", url: "/auth/login", payload: { username: b.user, password: PASS }, remoteAddress: `10.9.${++ipCounter}.1` });
    const cookie2 = `${otherDevice.cookies[0]!.name}=${otherDevice.cookies[0]!.value}`;
    expect((await call(b, "POST", "/auth/logout-all")).statusCode).toBe(200);
    expect((await call(b, "GET", "/auth/me")).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: cookie2 } })).statusCode).toBe(401);
    // Volver a entrar funciona.
    const again = await app.inject({ method: "POST", url: "/auth/login", payload: { username: b.user, password: PASS }, remoteAddress: `10.9.${++ipCounter}.1` });
    expect(again.statusCode).toBe(200);
  });

  it("cerrar sesión normal deja vivas las de otros dispositivos", async () => {
    const b = await biz("auth8");
    const other = await app.inject({ method: "POST", url: "/auth/login", payload: { username: b.user, password: PASS }, remoteAddress: `10.9.${++ipCounter}.1` });
    await call(b, "POST", "/auth/logout");
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${other.cookies[0]!.name}=${other.cookies[0]!.value}` } })).statusCode).toBe(200);
  });

  it.each([
    ["contraseña actual equivocada", { current: "otra-clave-cualquiera", next: "nueva-clave-larga-2027" }, /actual no es correcta/],
    ["nueva muy corta", { current: PASS, next: "corta1" }, /al menos 12/],
    ["nueva con el nombre del negocio", { current: PASS, next: "cetronik-2027-nueva" }, /usuario ni el nombre/],
    ["nueva igual a la actual", { current: PASS, next: PASS }, /distinta de la actual/],
    ["nueva repetitiva", { current: PASS, next: "aaaaaaaaaaaaaaab" }, /repite/],
  ])("cambio de contraseña rechazado: %s", async (_n, payload, msg) => {
    const b = await biz(`pw${++ipCounter}`);
    const r = await call(b, "POST", "/auth/password", payload);
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(msg);
    expect((await call(b, "GET", "/auth/me")).statusCode).toBe(200);
  });

  it("cambiar la contraseña cierra las otras sesiones y mantiene la actual", async () => {
    const b = await biz("auth9");
    const other = await app.inject({ method: "POST", url: "/auth/login", payload: { username: b.user, password: PASS }, remoteAddress: `10.9.${++ipCounter}.1` });
    const r = await call(b, "POST", "/auth/password", { current: PASS, next: "nueva-clave-larga-2027" });
    expect(r.statusCode).toBe(200);
    const fresh = r.cookies.find((c) => c.name === SESSION_COOKIE)!;
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${fresh.value}` } })).statusCode).toBe(200);
    expect((await call(b, "GET", "/auth/me")).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${other.cookies[0]!.name}=${other.cookies[0]!.value}` } })).statusCode).toBe(401);
    const login = (password: string) => app.inject({ method: "POST", url: "/auth/login", payload: { username: b.user, password }, remoteAddress: `10.9.${++ipCounter}.1` });
    expect((await login(PASS)).statusCode).toBe(401);
    expect((await login("nueva-clave-larga-2027")).statusCode).toBe(200);
  });

  it("una sesión sin versión (formato anterior) ya no sirve", async () => {
    const b = await biz("auth10");
    const user = await prisma.user.findUniqueOrThrow({ where: { username: b.user } });
    const legacy = createSession({ uid: user.id, tid: b.tenantId } as never, SECRET);
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${legacy}` } })).statusCode).toBe(401);
  });

  it("una sesión firmada con otro secreto o de un usuario borrado no entra", async () => {
    const b = await biz("auth5");
    const forged = createSession({ uid: "x", tid: b.tenantId, sv: 0 }, "z".repeat(40));
    expect((await app.inject({ method: "GET", url: "/orders", headers: { cookie: `${SESSION_COOKIE}=${forged}` } })).statusCode).toBe(401);
    const orphan = createSession({ uid: "no-existe", tid: b.tenantId, sv: 0 }, SECRET);
    const r = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${orphan}` } });
    expect(r.statusCode).toBe(401);
  });

  it("rechaza peticiones que cambian datos desde otro sitio (CSRF), aunque traigan la cookie", async () => {
    const b = await biz("csrf");
    const from = (site: string) =>
      app.inject({ method: "POST", url: "/expenses", headers: { cookie: b.cookie, "sec-fetch-site": site }, payload: { concept: "Prueba", amount: 1000 }, remoteAddress: b.ip });
    expect((await from("cross-site")).statusCode).toBe(403);
    expect((await from("same-site")).statusCode).toBe(403);
    expect((await from("same-origin")).statusCode).toBe(201);
    // Sin la cabecera (clientes que no son navegadores, pruebas) se mantiene SameSite=Lax + solo JSON.
    expect((await call(b, "POST", "/expenses", { concept: "Prueba", amount: 1000 })).statusCode).toBe(201);
    // Las lecturas no se bloquean y el login desde otro sitio tampoco puede fijar sesión.
    expect((await app.inject({ method: "GET", url: "/orders", headers: { cookie: b.cookie, "sec-fetch-site": "cross-site" } })).statusCode).toBe(200);
    const login = await app.inject({ method: "POST", url: "/auth/login", headers: { "sec-fetch-site": "cross-site" }, payload: { username: b.user, password: PASS }, remoteAddress: `10.9.${++ipCounter}.1` });
    expect(login.statusCode).toBe(403);
  });

  it("todas las rutas protegidas exigen sesión", async () => {
    const routes: [string, string][] = [
      ["POST", "/auth/logout-all"], ["POST", "/auth/password"], ["GET", "/orders"], ["GET", "/orders/urgent"], ["GET", "/orders/abc"], ["PATCH", "/orders/abc/needed-by"],
      ["GET", "/conversations"], ["GET", "/conversations/needs-help"], ["GET", "/conversations/abc"], ["POST", "/conversations/abc"], ["POST", "/conversations/abc/messages"], ["POST", "/conversations/abc/files"], ["GET", "/messages/files/abc"], ["POST", "/messages/abc/reaction"],
      ["GET", "/dashboard"], ["GET", "/expenses"], ["POST", "/expenses"], ["DELETE", "/expenses/abc"],
    ];
    for (const [m, u] of routes) {
      const r = await app.inject({ method: m as never, url: u, payload: m === "GET" || m === "DELETE" ? undefined : ({}) });
      expect(r.statusCode, `${m} ${u}`).toBe(401);
    }
  });

  it("las respuestas no se guardan en caché y una ruta inexistente responde 404 limpio", async () => {
    const b = await biz("auth6");
    expect((await call(b, "GET", "/orders")).headers["cache-control"]).toMatch(/no-store/);
    const nf = await call(b, "GET", "/no-existe");
    expect(nf.statusCode).toBe(404);
  });
});

describe("sesión deslizante", () => {
  it("renueva la cookie una vez al día de uso y no en cada petición", async () => {
    const b = await biz("desliza");
    const user = await prisma.user.findUniqueOrThrow({ where: { username: b.user } });
    const old = createSession({ uid: user.id, tid: user.tenantId, sv: user.sessionVersion }, SECRET, Date.now() - 3 * 86_400_000); // emitida hace 3 días
    const r = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: `${SESSION_COOKIE}=${old}` }, remoteAddress: b.ip });
    expect(r.statusCode).toBe(200);
    expect(r.cookies.map((c) => c.name)).toContain(SESSION_COOKIE);
    const fresh = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie: b.cookie }, remoteAddress: b.ip });
    expect(fresh.statusCode).toBe(200);
    expect(fresh.cookies).toHaveLength(0); // recién emitida: no se renueva
  });
});

describe("órdenes: listado, filtros y búsqueda", () => {
  let b: Biz;
  const ids: Record<string, string> = {};
  beforeAll(async () => {
    b = await biz("ord");
    const mk = (key: string, c: { fullName: string; phone: string }, type: string, brand?: string) =>
      createOrder(prisma, { tenantId: b.tenantId, customer: c, device: { type, brand, fault: "x" } }).then((o) => (ids[key] = o.id, o));
    await mk("lav", { fullName: "Ángela María Pérez", phone: "3001110001" }, "Lavadora", "Samsung"); // A-00
    await mk("nev", { fullName: "Bernardo Gómez Ruiz", phone: "3101110002" }, "Nevera", "Mabe"); // A-01
    await mk("tv", { fullName: "Ángela María Pérez", phone: "3001110001" }, "Televisor", "Sony"); // A-02
    await mk("lic", { fullName: "Carlos Eduardo Vélez", phone: "3201110003" }, "Licuadora"); // A-03
    await mk("done", { fullName: "Diana Carolina Soto", phone: "3151110004" }, "Plancha", "Oster"); // A-04
    await changeStatus(prisma, ids.done!, "RETURN_READY");
    await changeStatus(prisma, ids.done!, "DELIVERED");
    await sendQuote(prisma, ids.nev!, { laborCost: 10000, partsCost: 0 });
  });
  const list = async (qs = "") => (await call(b, "GET", `/orders${qs}`)).json<{ id: string; code: string; status: string; deviceType: string }[]>();

  it("por defecto lista lo que está en el taller y no los entregados", async () => {
    const codes = (await list()).map((o) => o.code).sort();
    expect(codes).toEqual(["A-00", "A-01", "A-02", "A-03"]);
  });

  it.each([
    ["QUOTE_SENT", ["A-01"]],
    ["RECEIVED", ["A-00", "A-02", "A-03"]],
    ["DELIVERED", ["A-04"]],
    ["READY", []],
    ["IN_REPAIR", []],
  ])("filtra por estado %s", async (status, codes) => {
    expect((await list(`?status=${status}`)).map((o) => o.code).sort()).toEqual(codes);
  });

  it.each([
    ["código exacto", "A-02", ["A-02"]],
    ["código sin guion", "a2", ["A-02"]],
    ["código en minúscula con espacio", "a 3", ["A-03"]],
    ["nombre parcial sin tilde en mayúsculas", "ANGELA", []], // la búsqueda distingue tildes: "Ángela" ≠ "ANGELA"
    ["nombre con tilde, parcial", "ángela", ["A-00", "A-02"]],
    ["apellido", "gómez", ["A-01"]],
    ["celular", "3001110001", ["A-00", "A-02"]],
    ["celular parcial", "0011100", ["A-00", "A-02"]],
    ["celular con +57 y espacios", "+57 300 111 0001", ["A-00", "A-02"]],
    ["dígitos sueltos no buscan por celular", "02", []],
    ["tipo de equipo", "nevera", ["A-01"]],
    ["marca", "sony", ["A-02"]],
    ["incluye entregados al buscar", "plancha", ["A-04"]],
    ["sin resultados", "zzzz", []],
  ])("busca por %s", async (_n, q, codes) => {
    expect((await list(`?q=${encodeURIComponent(q)}`)).map((o) => o.code).sort()).toEqual(codes);
  });

  it("una búsqueda con caracteres raros no rompe ni inyecta", async () => {
    for (const q of ["'; DROP TABLE \"Order\"; --", "%", "_", "\\", "<script>", "a".repeat(80), "😀"]) {
      const r = await call(b, "GET", `/orders?q=${encodeURIComponent(q)}`);
      expect(r.statusCode, q).toBe(200);
    }
    expect((await list()).length).toBe(4); // todo sigue ahí
  });

  it.each([["0"], ["201"], ["-1"], ["abc"], ["1.5"]])("limit=%s inválido → 400", async (n) => {
    expect((await call(b, "GET", `/orders?limit=${n}`)).statusCode).toBe(400);
  });
  it("limit válido recorta", async () => expect(await list("?limit=2")).toHaveLength(2));
  it("estado inválido → 400", async () => expect((await call(b, "GET", "/orders?status=NEGOTIATING")).statusCode).toBe(400));

  it("el detalle trae cliente, cotizaciones, historial y pagos; ids inexistentes 404", async () => {
    const r = (await call(b, "GET", `/orders/${ids.nev}`)).json();
    expect(r.customer.fullName).toBe("Bernardo Gómez Ruiz");
    expect(r.quotes).toHaveLength(1);
    expect(r.events.length).toBeGreaterThan(0);
    expect(Array.isArray(r.payments)).toBe(true);
    expect((await call(b, "GET", "/orders/no-existe")).statusCode).toBe(404);
  });
});

describe("órdenes: más de 100 equipos", () => {
  let b: Biz;
  let oldUrgent = "";
  beforeAll(async () => {
    b = await biz("muchos");
    const make = (i: number) =>
      createOrder(prisma, { tenantId: b.tenantId, customer: { fullName: `Cliente Numero${i} Apellido`, phone: `31${String(10000000 + i)}` }, device: dev() });
    // El primero (el más antiguo) es urgente; el resto, 149 más, llegan después.
    const first = await make(0);
    await prisma.order.update({ where: { id: first.id }, data: { neededBy: new Date(`${dayFromNow(-2)}T00:00:00Z`), receivedAt: new Date(Date.now() - 40 * 86_400_000) } });
    oldUrgent = first.id;
    for (let i = 1; i < 150; i++) await make(i);
    // 120 entregados para paginar.
    const done = await prisma.order.findMany({ where: { tenantId: b.tenantId, id: { not: oldUrgent } }, take: 120, orderBy: { receivedAt: "asc" }, select: { id: true } });
    await prisma.order.updateMany({ where: { id: { in: done.map((d) => d.id) } }, data: { status: "DELIVERED", finishedAt: new Date() } });
  }, 120_000);

  it("los equipos abiertos aparecen completos, con el urgente antiguo primero", async () => {
    const r = await call(b, "GET", "/orders");
    const rows = r.json<{ id: string; urgency: string | null }[]>();
    expect(rows).toHaveLength(30); // 150 − 120 entregados
    expect(rows[0]!.id).toBe(oldUrgent);
    expect(rows[0]!.urgency).toBe("OVERDUE");
    expect(r.headers["x-total-count"]).toBe("30");
  });

  it("entregados: de a 100 con total y se llega hasta el más antiguo", async () => {
    const p1 = await call(b, "GET", "/orders?status=DELIVERED");
    expect(p1.json()).toHaveLength(100);
    expect(p1.headers["x-total-count"]).toBe("120");
    const p2 = await call(b, "GET", "/orders?status=DELIVERED&offset=100");
    expect(p2.json()).toHaveLength(20);
    const ids = [...p1.json<{ id: string }[]>(), ...p2.json<{ id: string }[]>()].map((o) => o.id);
    expect(new Set(ids).size).toBe(120); // sin repetidos ni huecos entre páginas
    expect((await call(b, "GET", "/orders?status=DELIVERED&offset=-1")).statusCode).toBe(400);
  });

  it("una búsqueda también pagina y cuenta el total", async () => {
    const r = await call(b, "GET", "/orders?q=Apellido&limit=10&offset=140");
    expect(r.json()).toHaveLength(10);
    expect(r.headers["x-total-count"]).toBe("150");
  });
});

describe("urgencia por HTTP", () => {
  let b: Biz;
  const ids: Record<string, string> = {};
  beforeAll(async () => {
    b = await biz("urg");
    const mk = async (key: string, neededBy?: string, ph = "3003000001") => (ids[key] = (await createOrder(prisma, { tenantId: b.tenantId, customer: { ...customer, phone: ph }, device: dev(), neededBy })).id);
    await mk("none");
    await mk("far", dayFromNow(9));
    await mk("soon", dayFromNow(2));
    await mk("tomorrow", dayFromNow(1));
    await mk("today", dayFromNow(0));
    await mk("closed", dayFromNow(0));
    await changeStatus(prisma, ids.closed!, "RETURN_READY"); // ya listo: deja de ser urgente
    // vencido: no se puede crear con fecha pasada, se retrasa después
    await mk("late");
    await prisma.order.update({ where: { id: ids.late! }, data: { neededBy: new Date(`${dayFromNow(-2)}T00:00:00Z`) } });
  });

  it("el listado pone primero vencido, hoy, pronto y después el resto", async () => {
    const rows = (await call(b, "GET", "/orders")).json<{ id: string; urgency: string | null; neededBy: string | null }[]>();
    const order = rows.map((r) => r.urgency);
    expect(order.slice(0, 4)).toEqual(["OVERDUE", "TODAY", "SOON", "SOON"]);
    const rank = { OVERDUE: 0, TODAY: 1, SOON: 2, SCHEDULED: 3 } as Record<string, number>;
    const ranks = order.map((u) => (u ? rank[u]! : 9));
    expect([...ranks].sort((a, c) => a - c)).toEqual(ranks); // nunca un menos urgente antes de uno más urgente
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[ids.late!]!.urgency).toBe("OVERDUE");
    expect(byId[ids.far!]!.urgency).toBe("SCHEDULED");
    expect(byId[ids.none!]!.urgency).toBeNull();
    expect(byId[ids.closed!]!.urgency).toBeNull(); // RETURN_READY ya no cuenta
    expect(byId[ids.today!]!.neededBy).toBe(dayFromNow(0));
  });

  it("el contador cuenta vencidos, hoy y los próximos dos días (no los lejanos ni los ya listos)", async () => {
    const r = (await call(b, "GET", "/orders/urgent")).json();
    expect(r).toEqual({ count: 4, today: 2 }); // late + today + tomorrow + soon; de esos, hoy o vencidos = 2
  });

  it("el detalle incluye fecha y urgencia", async () => {
    const r = (await call(b, "GET", `/orders/${ids.today}`)).json();
    expect([r.neededBy, r.urgency]).toEqual([dayFromNow(0), "TODAY"]);
  });

  it("PATCH pone, cambia y quita la fecha", async () => {
    const set = await call(b, "PATCH", `/orders/${ids.none}/needed-by`, { neededBy: dayFromNow(0) });
    expect([set.statusCode, set.json().urgency]).toEqual([200, "TODAY"]);
    const move = await call(b, "PATCH", `/orders/${ids.none}/needed-by`, { neededBy: dayFromNow(7) });
    expect(move.json().urgency).toBe("SCHEDULED");
    const clear = await call(b, "PATCH", `/orders/${ids.none}/needed-by`, { neededBy: null });
    expect([clear.json().neededBy, clear.json().urgency]).toEqual([null, null]);
  });

  it.each([
    ["sin cuerpo", undefined],
    ["campo ausente", {}],
    ["formato malo", { neededBy: "10/12/2026" }],
    ["fecha imposible", { neededBy: "2026-02-31" }],
    ["fecha pasada", { neededBy: "2020-01-01" }],
    ["número", { neededBy: 20261210 }],
    ["texto libre", { neededBy: "mañana" }],
  ])("PATCH inválido (%s) → 400 y no cambia nada", async (_n, payload) => {
    const before = (await call(b, "GET", `/orders/${ids.far}`)).json().neededBy;
    const r = await call(b, "PATCH", `/orders/${ids.far}/needed-by`, payload);
    expect(r.statusCode).toBe(400);
    expect((await call(b, "GET", `/orders/${ids.far}`)).json().neededBy).toBe(before);
  });

  it("orden inexistente 404; orden cerrada 400; y otro negocio no puede tocarla", async () => {
    expect((await call(b, "PATCH", "/orders/no-existe/needed-by", { neededBy: dayFromNow(1) })).statusCode).toBe(404);
    await changeStatus(prisma, ids.closed!, "DELIVERED");
    expect((await call(b, "PATCH", `/orders/${ids.closed}/needed-by`, { neededBy: dayFromNow(1) })).statusCode).toBe(400);
    const other = await biz("urg2");
    const r = await call(other, "PATCH", `/orders/${ids.far}/needed-by`, { neededBy: dayFromNow(1) });
    expect(r.statusCode).toBe(404);
    expect((await call(b, "GET", `/orders/${ids.far}`)).json().neededBy).toBe(dayFromNow(9));
  });
});

describe("aislamiento total entre negocios", () => {
  it("un negocio no ve nada del otro en ninguna ruta", async () => {
    const [a, z] = [await biz("isoa"), await biz("isoz")];
    const o = await createOrder(prisma, { tenantId: a.tenantId, customer, device: dev(), neededBy: dayFromNow(0), deposit: { amount: 1000, paid: true } });
    await recordMessage(prisma, { tenantId: a.tenantId, phone: "+573002000001", role: "CUSTOMER", body: "secreto" });
    await prisma.expense.create({ data: { tenantId: a.tenantId, concept: "Gasto de A", amount: 5000 } });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: a.tenantId } });
    const exp = await prisma.expense.findFirstOrThrow({ where: { tenantId: a.tenantId } });

    expect((await call(z, "GET", "/orders")).json()).toEqual([]);
    expect((await call(z, "GET", "/orders?q=Camila")).json()).toEqual([]);
    expect((await call(z, "GET", `/orders/${o.id}`)).statusCode).toBe(404);
    expect((await call(z, "GET", "/orders/urgent")).json()).toEqual({ count: 0, today: 0 });
    expect((await call(z, "GET", "/conversations")).json()).toEqual([]);
    expect((await call(z, "GET", "/conversations/needs-help")).json()).toEqual({ count: 0 });
    expect((await call(z, "GET", `/conversations/${conv.id}`)).statusCode).toBe(404);
    expect((await call(z, "POST", `/conversations/${conv.id}`, { action: "pause" })).statusCode).toBe(404);
    expect((await call(z, "POST", `/conversations/${conv.id}/messages`, { text: "hola" })).statusCode).toBe(404);
    expect((await call(z, "GET", "/expenses?from=2020-01-01&to=2099-12-31")).json()).toEqual([]);
    expect((await call(z, "DELETE", `/expenses/${exp.id}`)).statusCode).toBe(404);
    expect((await call(z, "POST", "/expenses", { concept: "x", amount: 100, orderCode: o.code })).statusCode).toBe(400); // el código A-00 de A no existe en Z
    const d = (await call(z, "GET", "/dashboard?from=2026-12-01&to=2026-12-31")).json();
    expect([d.income.total, d.expenses.total, d.received.count]).toEqual([0, 0, 0]);
    // y lo de A sigue intacto
    expect((await call(a, "GET", `/orders/${o.id}`)).statusCode).toBe(200);
    expect((await call(a, "GET", "/expenses?from=2020-01-01&to=2099-12-31")).json()).toHaveLength(1);
  });
});

describe("conversaciones por HTTP", () => {
  let b: Biz;
  let convId: string;
  beforeAll(async () => {
    b = await biz("chat");
    const o = await createOrder(prisma, { tenantId: b.tenantId, customer, device: dev() });
    await sendQuote(prisma, o.id, { laborCost: 120000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: "¿Me hace descuento?" });
    convId = (await prisma.conversation.findFirstOrThrow({ where: { tenantId: b.tenantId } })).id;
  });

  it("la bandeja marca el chat que pide ayuda, con motivo y códigos de equipo", async () => {
    const list = (await call(b, "GET", "/conversations")).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ needsHelp: true, botPaused: true, escalationReason: "Quiere negociar el precio", lastText: "¿Me hace descuento?" });
    expect(list[0].orderCodes).toEqual(["A-00"]);
    expect((await call(b, "GET", "/conversations/needs-help")).json()).toEqual({ count: 1 });
  });

  it("con cientos de chats, uno viejo se encuentra al buscarlo, al abrirlo desde su equipo o si espera respuesta", async () => {
    const m = await biz("chat-many");
    const old = new Date("2026-01-01T12:00:00Z");
    await call(m, "POST", "/orders", { customerName: "Úrsula Peña", customerPhone: "3110000001", deviceType: "Nevera", fault: "Otra" });
    await call(m, "POST", "/orders", { customerName: "Hermano De Úrsula", customerPhone: "3110000001", deviceType: "Horno", fault: "Otra" });
    await call(m, "POST", "/orders", { customerName: "Zoila Viejo", customerPhone: "3110000002", deviceType: "Nevera", fault: "Otra" });
    await prisma.conversation.updateMany({ where: { tenantId: m.tenantId }, data: { lastMessageAt: old } });
    await prisma.conversation.createMany({ data: Array.from({ length: 320 }, (_, i) => ({ tenantId: m.tenantId, phone: `+57320${String(i).padStart(7, "0")}`, lastText: "hola", lastMessageAt: new Date() })) });
    const list = async (qs = "") => (await call(m, "GET", `/conversations${qs}`)).json<{ id: string; phone: string; orderCodes: string[]; names: string[] }[]>();
    const has = async (qs: string, phone = "+573110000001") => (await list(qs)).some((c) => c.phone === phone);
    expect(await has("")).toBe(false);
    expect(await has("?q=ursula")).toBe(true);
    expect(await has("?q=A-01")).toBe(true); // el equipo de la segunda persona con ese celular
    expect(await has("?q=3110000001")).toBe(true);
    expect(await has("?tel=%2B573110000001")).toBe(true);
    const chat = (await list("?q=ursula")).find((c) => c.phone === "+573110000001")!;
    expect(chat.orderCodes).toEqual(["A-01", "A-00"]);
    expect(chat.names.sort()).toEqual(["Hermano De Úrsula", "Úrsula Peña"]);
    expect(await has(`?id=${chat.id}`)).toBe(true);
    await prisma.conversation.updateMany({ where: { tenantId: m.tenantId, phone: "+573110000002" }, data: { needsHelp: true } });
    expect((await list())[0]!.phone).toBe("+573110000002");
    expect((await list("?tel=%2B573110000001")).filter((c) => c.phone === "+573110000001")).toHaveLength(1);
    // Otro negocio no lo ve ni sabiendo el celular o el identificador.
    expect(await (async () => (await call(b, "GET", `/conversations?tel=%2B573110000001&id=${chat.id}`)).json().some((c: { id: string }) => c.id === chat.id))()).toBe(false);
  });

  it("el hilo trae mensajes con rol, plantilla y código de equipo", async () => {
    const t = (await call(b, "GET", `/conversations/${convId}`)).json();
    const roles = t.messages.map((m: { role: string }) => m.role);
    expect(roles).toEqual(["BOT", "BOT", "CUSTOMER"]);
    expect(t.messages[1].template).toBe("quote");
    expect(t.messages.every((m: { orderCode: string }) => m.orderCode === "A-00")).toBe(true);
    expect(t.hasOlder).toBe(false);
  });

  it("el taller responde: se registra (201), se da por atendido y cuenta baja a 0", async () => {
    const r = await call(b, "POST", `/conversations/${convId}/messages`, { text: "  Claro, lo dejamos en 110.000  " });
    expect(r.statusCode).toBe(201);
    expect((await call(b, "GET", "/conversations/needs-help")).json()).toEqual({ count: 0 });
    const t = (await call(b, "GET", `/conversations/${convId}`)).json();
    expect(t.messages.at(-1)).toMatchObject({ role: "AGENT", text: "Claro, lo dejamos en 110.000" });
  });

  it.each([
    ["sin texto", {}],
    ["vacío", { text: "" }],
    ["solo espacios", { text: "   " }],
    ["no es texto", { text: 5 }],
    ["demasiado largo", { text: "x".repeat(4001) }],
  ])("mensaje del taller %s → 400", async (_n, payload) => {
    expect((await call(b, "POST", `/conversations/${convId}/messages`, payload)).statusCode).toBe(400);
  });

  it.each([
    ["pause", { botPaused: true }],
    ["resume", { botPaused: false }],
    ["resolve", {}],
  ])("acción %s devuelve el chat actualizado", async (action, expected) => {
    const r = await call(b, "POST", `/conversations/${convId}`, { action });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject(expected);
  });

  it.each([[{ action: "delete" }], [{}], [{ action: 5 }], [undefined]])("acción inválida %j → 400", async (payload) => {
    expect((await call(b, "POST", `/conversations/${convId}`, payload)).statusCode).toBe(400);
  });

  it("parámetro 'before' inválido → 400; conversación inexistente → 404", async () => {
    expect((await call(b, "GET", `/conversations/${convId}?before=ayer`)).statusCode).toBe(400);
    expect((await call(b, "GET", "/conversations/no-existe")).statusCode).toBe(404);
  });
});

describe("gastos y dashboard por HTTP", () => {
  let b: Biz;
  beforeAll(async () => (b = await biz("gas")));
  const post = (payload: unknown) => call(b, "POST", "/expenses", payload);

  it.each([
    ["monto cero", { concept: "x", amount: 0 }],
    ["monto negativo", { concept: "x", amount: -5 }],
    ["monto decimal", { concept: "x", amount: 10.5 }],
    ["monto como texto", { concept: "x", amount: "100" }],
    ["monto exagerado", { concept: "x", amount: 100_000_001 }],
    ["sin concepto", { amount: 100 }],
    ["concepto en blanco", { concept: "   ", amount: 100 }],
    ["concepto larguísimo", { concept: "x".repeat(121), amount: 100 }],
    ["categoría larguísima", { concept: "x", amount: 100, category: "c".repeat(41) }],
    ["fecha mala", { concept: "x", amount: 100, spentAt: "ayer" }],
    ["código de orden inexistente", { concept: "x", amount: 100, orderCode: "Q-77" }],
    ["código con formato inválido", { concept: "x", amount: 100, orderCode: "###" }],
    ["sin cuerpo", undefined],
  ])("rechaza gasto con %s", async (_n, payload) => {
    expect((await post(payload)).statusCode).toBe(400);
  });

  it("acepta valores límite y limpia espacios", async () => {
    const r = await post({ concept: "  Soldadura  ", category: "  Insumos ", amount: 100_000_000 });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ concept: "Soldadura", category: "Insumos", amount: 100_000_000 });
    expect((await post({ concept: "c".repeat(120), amount: 1 })).statusCode).toBe(201);
    expect((await post({ concept: "sin categoría", amount: 1, category: "" })).json().category).toBeNull();
  });

  it("asocia el gasto a una orden por código, sin importar cómo se escriba", async () => {
    const o = await createOrder(prisma, { tenantId: b.tenantId, customer, device: dev() });
    for (const code of [o.code, o.code.toLowerCase(), o.code.replace("-", " ")]) {
      const r = await post({ concept: "Repuesto", amount: 1000, orderCode: code });
      expect(r.statusCode, code).toBe(201);
      expect(r.json().orderId).toBe(o.id);
    }
  });

  it("el listado respeta el rango y el borrado funciona una sola vez", async () => {
    const old = await post({ concept: "Viejo", amount: 7000, spentAt: "2024-03-15" });
    const inRange = (await call(b, "GET", "/expenses?from=2024-03-01&to=2024-03-31")).json();
    expect(inRange.map((e: { concept: string }) => e.concept)).toEqual(["Viejo"]);
    expect((await call(b, "GET", "/expenses?from=2024-04-01&to=2024-04-30")).json()).toEqual([]);
    const id = old.json().id;
    expect((await call(b, "DELETE", `/expenses/${id}`)).statusCode).toBe(200);
    expect((await call(b, "DELETE", `/expenses/${id}`)).statusCode).toBe(404);
  });

  it.each([
    ["fecha inicial posterior", "?from=2026-12-10&to=2026-12-01", 400],
    ["rango de más de 400 días", "?from=2024-01-01&to=2026-12-01", 400],
    ["formato de fecha malo", "?from=10-12-2026", 400],
    ["rango de un solo día", "?from=2026-12-01&to=2026-12-01", 200],
    ["rango de 400 días exactos", "?from=2025-10-27&to=2026-12-01", 200],
    ["sin parámetros (mes en curso)", "", 200],
  ])("dashboard: %s → %s", async (_n, qs, code) => {
    expect((await call(b, "GET", `/dashboard${qs}`)).statusCode).toBe(code);
  });

  it("el dashboard por HTTP coincide con los datos: ingresos, gastos y utilidad", async () => {
    const t = await biz("gas2");
    const o = await createOrder(prisma, { tenantId: t.tenantId, customer, device: dev(), deposit: { amount: 20000, paid: true } });
    await sendQuote(prisma, o.id, { laborCost: 100000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    await call(t, "POST", "/expenses", { concept: "Soldadura", category: "Insumos", amount: 15000 });
    const d = (await call(t, "GET", "/dashboard?from=2026-12-01&to=2026-12-31")).json();
    expect(d).toMatchObject({ income: { total: 100000, deposits: 20000, balances: 80000 }, expenses: { total: 15000 }, profit: 85000, repaired: { count: 1 } });
    expect(d.expenses.byCategory).toEqual([{ category: "Insumos", total: 15000 }]);
  });
});

describe("editar gastos por HTTP", () => {
  let b: Biz;
  let id: string;
  beforeAll(async () => {
    b = await biz("edit");
    id = (await call(b, "POST", "/expenses", { concept: "Fusible", category: "Repuestos", amount: 5000, spentAt: "2026-12-01" })).json().id;
  });
  const patch = (payload: unknown, who: Biz = b, target = id) => call(who, "PATCH", `/expenses/${target}`, payload);

  it("cambia nombre y valor sin tocar lo demás", async () => {
    const r = await patch({ concept: "  Fusible 10A ", amount: 6500 });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ concept: "Fusible 10A", amount: 6500, category: "Repuestos" });
    expect(r.json().spentAt).toContain("2026-12-01");
  });

  it("cambia o quita la categoría y cambia la fecha", async () => {
    expect((await patch({ category: null })).json().category).toBeNull();
    expect((await patch({ category: "Insumos" })).json().category).toBe("Insumos");
    expect((await patch({ spentAt: "2026-11-20" })).json().spentAt).toContain("2026-11-20");
  });

  it.each([
    ["sin cambios", {}],
    ["monto cero", { amount: 0 }],
    ["monto decimal", { amount: 1.5 }],
    ["monto exagerado", { amount: 100_000_001 }],
    ["concepto en blanco", { concept: "   " }],
    ["concepto larguísimo", { concept: "x".repeat(121) }],
    ["fecha mala", { spentAt: "ayer" }],
  ])("rechaza edición con %s y no cambia nada", async (_n, payload) => {
    const before = (await call(b, "GET", "/expenses?from=2026-11-01&to=2026-12-31")).json();
    expect((await patch(payload)).statusCode).toBe(400);
    expect((await call(b, "GET", "/expenses?from=2026-11-01&to=2026-12-31")).json()).toEqual(before);
  });

  it("gasto inexistente o de otro negocio → 404; sin sesión → 401", async () => {
    expect((await patch({ amount: 100 }, b, "no-existe")).statusCode).toBe(404);
    const other = await biz("edit2");
    expect((await patch({ amount: 100 }, other)).statusCode).toBe(404);
    expect((await call(null, "PATCH", `/expenses/${id}`, { amount: 100 })).statusCode).toBe(401);
    expect((await call(b, "GET", "/expenses?from=2026-11-01&to=2026-12-31")).json()[0].amount).toBe(6500);
  });
});

describe("editar equipos por HTTP", () => {
  let b: Biz;
  beforeAll(async () => (b = await biz("eq")));
  const make = (ph = "3004000001", name = "Marta Lucía Rojas") =>
    createOrder(prisma, { tenantId: b.tenantId, customer: { fullName: name, phone: ph }, device: { type: "Lavadora", brand: "LG", model: "WT-1", fault: "No enciende", accessories: "Manguera" } });
  const patch = (id: string, payload: unknown, who: Biz = b) => call(who, "PATCH", `/orders/${id}`, payload);
  const events = async (id: string) => (await call(b, "GET", `/orders/${id}`)).json().events.map((e: { type: string; note: string }) => [e.type, e.note]);

  it("corrige tipo, marca, modelo, falla y accesorios, limpiando espacios", async () => {
    const o = await make();
    const r = await patch(o.id, { deviceType: "  Lavadora   carga superior ", brand: " Samsung ", model: "WA-9", fault: "  No centrifuga ", accessories: "Manguera y tapa" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ deviceType: "Lavadora carga superior", brand: "Samsung", model: "WA-9", fault: "No centrifuga", accessories: "Manguera y tapa", code: o.code });
    expect((await events(o.id)).at(-1)).toEqual(["EDITED", "Se corrigió: tipo, falla, marca, modelo, accesorios"]);
  });

  it("quita marca, modelo y accesorios con null o vacío", async () => {
    const o = await make("3004000002");
    const r = (await patch(o.id, { brand: null, model: "   ", accessories: "" })).json();
    expect([r.brand, r.model, r.accessories]).toEqual([null, null, null]);
  });

  it("no cambia el estado, el código, el dinero ni la urgencia", async () => {
    const o = await createOrder(prisma, { tenantId: b.tenantId, customer: { fullName: "Pablo Emilio Díaz", phone: "3004000003" }, device: dev(), neededBy: dayFromNow(1), deposit: { amount: 9000, paid: true } });
    await sendQuote(prisma, o.id, { laborCost: 50000, partsCost: 0 });
    const r = (await patch(o.id, { fault: "Hace ruido" })).json();
    expect([r.status, r.code, r.depositAmount, r.depositPaid, r.neededBy]).toEqual(["QUOTE_SENT", o.code, 9000, true, dayFromNow(1)]);
    expect(r.quotes).toHaveLength(1);
  });

  it("si no cambia nada no ensucia el historial", async () => {
    const o = await make("3004000004");
    const before = (await events(o.id)).length;
    expect((await patch(o.id, { fault: "No enciende", brand: "LG" })).statusCode).toBe(200);
    expect((await events(o.id)).length).toBe(before);
  });

  it.each([
    ["sin cambios", {}],
    ["sin cuerpo", undefined],
    ["campo desconocido (estado)", { status: "DELIVERED" }],
    ["campo desconocido (precio)", { finalPrice: 1 }],
    ["tipo en blanco", { deviceType: "  " }],
    ["falla en blanco", { fault: "" }],
    ["falla larguísima", { fault: "x".repeat(501) }],
    ["tipo no es texto", { deviceType: 5 }],
    ["nombre en blanco", { customerName: "  " }],
    ["celular inválido", { customerPhone: "12345" }],
    ["celular fijo", { customerPhone: "6015551234" }],
    ["celular de quien entrega inválido", { deliveredByPhone: "abc" }],
  ])("rechaza edición con %s y no cambia nada", async (_n, payload) => {
    const o = await make("3004000005");
    const before = JSON.stringify((await call(b, "GET", `/orders/${o.id}`)).json());
    expect((await patch(o.id, payload)).statusCode).toBe(400);
    expect(JSON.stringify((await call(b, "GET", `/orders/${o.id}`)).json())).toBe(before);
  });

  it("cambiar solo el nombre enlaza a otro cliente y no toca los demás equipos del anterior", async () => {
    const a = await make("3004000006", "Julio César Pardo");
    const other = await make("3004000006", "Julio César Pardo");
    const r = (await patch(a.id, { customerName: "Julio Cesar Pardo Ríos" })).json();
    expect(r.customer.fullName).toBe("Julio Cesar Pardo Ríos");
    expect(r.customer.phone).toBe("+573004000006");
    expect((await call(b, "GET", `/orders/${other.id}`)).json().customer.fullName).toBe("Julio César Pardo");
    expect((await events(a.id)).at(-1)![1]).toBe("Se corrigió: nombre del cliente");
  });

  it("si el cliente nuevo ya existe lo reutiliza (no duplica)", async () => {
    const a = await make("3004000007", "Rosa Elena Mora");
    const z = await make("3004000008", "Rosa Elena Mora");
    const r = (await patch(a.id, { customerPhone: "300 400 0008" })).json();
    expect(r.customerId).toBe((await call(b, "GET", `/orders/${z.id}`)).json().customerId);
    expect(await prisma.customer.count({ where: { tenantId: b.tenantId, phone: "+573004000008" } })).toBe(1);
  });

  it("al cambiar el celular, los avisos pendientes pasan al chat del número nuevo", async () => {
    const o = await make("3004000009", "Hernán David Silva");
    const oldConv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: b.tenantId, phone: "+573004000009" } });
    expect(await prisma.message.count({ where: { orderId: o.id, conversationId: oldConv.id, status: "QUEUED" } })).toBe(1);
    await patch(o.id, { customerPhone: "3014000009" });
    const newConv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: b.tenantId, phone: "+573014000009" } });
    expect(await prisma.message.count({ where: { orderId: o.id, conversationId: newConv.id, status: "QUEUED" } })).toBe(1);
    expect(await prisma.message.count({ where: { orderId: o.id, conversationId: oldConv.id } })).toBe(0);
  });

  it("los mensajes ya enviados no se mueven", async () => {
    const o = await make("3004000010", "Gloria Inés Vega");
    await prisma.message.updateMany({ where: { orderId: o.id }, data: { status: "SENT", sentAt: new Date() } });
    const oldConv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: b.tenantId, phone: "+573004000010" } });
    await patch(o.id, { customerPhone: "3014000010" });
    expect(await prisma.message.count({ where: { orderId: o.id, conversationId: oldConv.id, status: "SENT" } })).toBe(1);
  });

  it("edita quién lo entregó y su celular", async () => {
    const o = await make("3004000011");
    const r = (await patch(o.id, { deliveredByName: " Hijo de la clienta ", deliveredByPhone: "3114000011" })).json();
    expect([r.deliveredByName, r.deliveredByPhone]).toEqual(["Hijo de la clienta", "+573114000011"]);
    const c = (await patch(o.id, { deliveredByName: null, deliveredByPhone: null })).json();
    expect([c.deliveredByName, c.deliveredByPhone]).toEqual([null, null]);
  });

  it("la búsqueda encuentra el equipo por los datos corregidos y no por los viejos", async () => {
    const o = await make("3004000012", "Iván Darío Toro");
    await patch(o.id, { brand: "Whirlpoolx", customerName: "Iván Dario Toro Gil" });
    const ids = async (q: string) => (await call(b, "GET", `/orders?q=${encodeURIComponent(q)}`)).json().map((x: { id: string }) => x.id);
    expect(await ids("whirlpoolx")).toEqual([o.id]);
    expect(await ids("toro gil")).toEqual([o.id]);
    expect(await ids("Darío Toro")).not.toContain(o.id);
  });

  it("equipo cerrado 400, inexistente 404, de otro negocio 404, sin sesión 401", async () => {
    const o = await make("3004000013");
    await changeStatus(prisma, o.id, "RETURN_READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    expect((await patch(o.id, { fault: "otra" })).statusCode).toBe(400);
    expect((await patch("no-existe", { fault: "otra" })).statusCode).toBe(404);
    const live = await make("3004000014");
    expect((await patch(live.id, { fault: "intruso" }, await biz("eq2"))).statusCode).toBe(404);
    expect((await call(null, "PATCH", `/orders/${live.id}`, { fault: "x" })).statusCode).toBe(401);
    expect((await call(b, "GET", `/orders/${live.id}`)).json().fault).toBe("No enciende");
  });
});


describe("registrar un equipo desde el portal (POST /orders)", () => {
  const body = (over: Record<string, unknown> = {}) => ({
    customerName: "María Fernanda Gómez",
    customerPhone: "300 123 4567",
    deviceType: "Lavadora",
    brand: "Samsung",
    model: "WA90",
    fault: "No centrifuga",
    consent: true,
    ...over,
  });

  it("registra el equipo, devuelve el código, deja el aviso en cola y anota quién lo registró", async () => {
    const b = await biz("reg-ok");
    const r = await call(b, "POST", "/orders", body({ deliveredByName: "Pedro Ruiz", deliveredByPhone: "310 987 6543", depositAmount: 50000, depositPaid: true, neededBy: dayFromNow(1) }));
    expect(r.statusCode).toBe(201);
    const { id, code } = r.json();
    expect(code).toBe("A-00");
    const o = await prisma.order.findFirstOrThrow({ where: { id }, include: { customer: true, events: true } });
    expect(o).toMatchObject({ tenantId: b.tenantId, status: "RECEIVED", brand: "Samsung", model: "WA90", depositAmount: 50000, depositPaid: true, deliveredByName: "Pedro Ruiz" });
    expect(o.customer).toMatchObject({ fullName: "María Fernanda Gómez", phone: "+573001234567", consentChannel: "VERBAL_LOCAL" });
    expect(o.neededBy).not.toBeNull();
    expect(o.events[0]!.actorId).not.toBeNull();
    expect(await prisma.payment.count({ where: { orderId: id, kind: "DEPOSIT" } })).toBe(1);
    expect((await prisma.message.findMany({ where: { orderId: id, direction: "OUT" } })).map((m) => m.template)).toEqual(["reception"]);
    expect((await call(b, "GET", `/orders/${id}`)).json().code).toBe("A-00");
  });

  it("solo con lo obligatorio, y los códigos siguen en orden", async () => {
    const b = await biz("reg-min");
    const a = await call(b, "POST", "/orders", { customerName: "Luis Díaz", customerPhone: "3001000002", deviceType: "Nevera", fault: "No enfría", consent: true });
    const c = await call(b, "POST", "/orders", { customerName: "Sara Gómez Ruiz", customerPhone: "3205551122", deviceType: "Televisor", fault: "No enciende", consent: true });
    expect([a.json().code, c.json().code]).toEqual(["A-00", "A-01"]);
  });

  it("un abono sin recibir queda pendiente (sin pago registrado)", async () => {
    const b = await biz("reg-dep");
    const r = await call(b, "POST", "/orders", body({ depositAmount: 50000, depositPaid: false }));
    const o = await prisma.order.findFirstOrThrow({ where: { id: r.json().id } });
    expect([o.depositAmount, o.depositPaid]).toEqual([50000, false]);
    expect(await prisma.payment.count({ where: { orderId: o.id } })).toBe(0);
  });

  it("ya no se pide la autorización de datos: se registra sin decirlo, y si viene true se guarda", async () => {
    const b = await biz("reg-consent");
    const sin = await call(b, "POST", "/orders", body({ consent: undefined }));
    expect(sin.statusCode).toBe(201);
    const no = await call(b, "POST", "/orders", body({ consent: false, deviceType: "Nevera" }));
    expect(no.statusCode).toBe(201);
    const cust = await prisma.customer.findFirstOrThrow({ where: { tenantId: b.tenantId } });
    expect(cust.consentAt).toBeNull();
    const si = await call(b, "POST", "/orders", body({ consent: true, customerName: "Otra", customerPhone: "3005550123" }));
    expect(si.statusCode).toBe(201);
    expect((await prisma.customer.findFirstOrThrow({ where: { tenantId: b.tenantId, fullName: "Otra" } })).consentChannel).toBe("VERBAL_LOCAL");
  });

  it("acepta clientes de otro país: se guarda con su código y el aviso sale a ese número", async () => {
    const b = await biz("reg-intl");
    const r = await call(b, "POST", "/orders", body({ customerPhone: "+34 600 123 456", consent: undefined }));
    expect(r.statusCode).toBe(201);
    const o = await prisma.order.findFirstOrThrow({ where: { id: r.json().id }, include: { customer: true } });
    expect(o.customer.phone).toBe("+34600123456");
    expect((await prisma.message.findMany({ where: { orderId: o.id, direction: "OUT" } })).map((m) => m.template)).toEqual(["reception"]);
    // El mismo número escrito con «00» es el mismo cliente.
    const again = await call(b, "POST", "/orders", body({ customerPhone: "0034600123456", deviceType: "Nevera", consent: undefined }));
    expect(again.statusCode).toBe(201);
    expect(await prisma.customer.count({ where: { tenantId: b.tenantId } })).toBe(1);
    // Quien entrega también puede ser de otro país.
    const d = await call(b, "POST", "/orders", body({ deliveredByName: "Ana", deliveredByPhone: "+58 414 1234567", deviceType: "Televisor", consent: undefined }));
    expect((await prisma.order.findFirstOrThrow({ where: { id: d.json().id } })).deliveredByPhone).toBe("+584141234567");
  });

  it("rechaza números de otro país mal escritos", async () => {
    const b = await biz("reg-intl-bad");
    for (const customerPhone of ["+34", "+0 600 123 456", "+57 601 234 5678", "600123456"]) {
      const r = await call(b, "POST", "/orders", body({ customerPhone, consent: undefined }));
      expect(r.statusCode, customerPhone).toBe(400);
      expect(r.json().error).toContain("Celular inválido");
    }
    expect(await prisma.order.count({ where: { tenantId: b.tenantId } })).toBe(0);
  });

  it("con el precio y «ya aceptó»: queda aprobado, en reparación, y el aviso confirma el valor", async () => {
    const b = await biz("reg-price-ok");
    const r = await call(b, "POST", "/orders", body({ consent: undefined, price: 190000, priceAccepted: true, depositAmount: 50000, depositPaid: true }));
    expect(r.statusCode).toBe(201);
    const o = await prisma.order.findFirstOrThrow({ where: { id: r.json().id }, include: { quotes: true, events: true } });
    expect(o).toMatchObject({ status: "IN_REPAIR", finalPrice: 190000 });
    expect(o.quotes).toHaveLength(1);
    expect(o.quotes[0]).toMatchObject({ version: 1, total: 190000, status: "APPROVED" });
    expect(o.quotes[0]!.answeredAt).not.toBeNull();
    expect(o.events.map((e) => e.toStatus)).toEqual(["RECEIVED", "IN_REPAIR"]);
    expect(o.events.every((e) => e.actorId)).toBe(true);
    const msgs = await prisma.message.findMany({ where: { orderId: o.id, direction: "OUT" } });
    expect(msgs.map((m) => m.template)).toEqual(["reception_agreed"]);
    expect(msgs[0]!.body.replace(/\s/g, " ")).toContain("$ 190.000");
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "QUOTE_DAILY" } })).toBe(0);
    // El detalle ya muestra precio y saldo.
    const d = (await call(b, "GET", `/orders/${o.id}`)).json();
    expect(d.finalPrice).toBe(190000);
  });

  it("con el precio y «falta su respuesta»: queda cotizado, con recordatorios, y se aprueba después desde el portal", async () => {
    const b = await biz("reg-price-wait");
    const r = await call(b, "POST", "/orders", body({ consent: undefined, price: 120000, priceAccepted: false }));
    expect(r.statusCode).toBe(201);
    const id = r.json().id as string;
    const o = await prisma.order.findFirstOrThrow({ where: { id }, include: { quotes: true } });
    expect(o).toMatchObject({ status: "QUOTE_SENT", finalPrice: null });
    // La lista muestra el precio que falta por aceptar; al aprobarlo pasa a ser el acordado.
    const listed = async () => (await call(b, "GET", "/orders")).json().find((x: { id: string }) => x.id === id);
    expect(await listed()).toMatchObject({ pendingPrice: 120000, finalPrice: null });
    expect(o.quotes[0]).toMatchObject({ version: 1, total: 120000, status: "SENT" });
    const msgs = await prisma.message.findMany({ where: { orderId: id, direction: "OUT" } });
    expect(msgs.map((m) => m.template)).toEqual(["reception_quote"]);
    expect(msgs[0]!.body).toContain("Aprobar");
    expect(await prisma.reminder.count({ where: { orderId: id, kind: "QUOTE_DAILY", sentAt: null, cancelledAt: null } })).toBeGreaterThan(0);
    // Sin decir si aceptó, se asume que falta su respuesta (lo más seguro).
    const noSay = await call(b, "POST", "/orders", body({ consent: undefined, price: 90000, deviceType: "Nevera" }));
    expect((await prisma.order.findFirstOrThrow({ where: { id: noSay.json().id } })).status).toBe("QUOTE_SENT");
    // Cuando responde, el flujo normal sigue.
    expect((await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" })).statusCode).toBe(200);
    expect(await prisma.order.findFirstOrThrow({ where: { id } })).toMatchObject({ status: "IN_REPAIR", finalPrice: 120000 });
    expect(await listed()).toMatchObject({ pendingPrice: null, finalPrice: 120000 });
    expect(await prisma.reminder.count({ where: { orderId: id, kind: "QUOTE_DAILY", sentAt: null, cancelledAt: null } })).toBe(0);
  });

  it("flujo completo desde el registro con precio: reparación → listo → entrega, con saldo, costos y ganancia", async () => {
    const b = await biz("reg-price-flow");
    const r = await call(b, "POST", "/orders", body({ consent: undefined, price: 200000, priceAccepted: true, depositAmount: 50000, depositPaid: true }));
    const id = r.json().id as string;
    // Ya aprobado: no se puede volver a responder la cotización ni saltarla con «ya pagó».
    expect((await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" })).statusCode).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/prepaid`, { amount: 200000 })).statusCode).toBe(400);
    // Costos internos en cualquier etapa.
    expect((await call(b, "POST", `/orders/${id}/costs`, { concept: "Tarjeta", amount: 70000 })).statusCode).toBe(201);
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "READY" })).json().status).toBe("READY");
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" })).json().status).toBe("DELIVERED");
    const d = (await call(b, "GET", `/orders/${id}`)).json();
    expect(d).toMatchObject({ status: "DELIVERED", finalPrice: 200000, costTotal: 70000 });
    // Cobrado: el abono de 50.000 más el saldo de 150.000 al entregar.
    const paid = await prisma.payment.aggregate({ where: { orderId: id }, _sum: { amount: true } });
    expect(paid._sum.amount).toBe(200000);
    // El cliente solo recibió avisos de recepción, listo y entrega; nunca el costo.
    const msgs = await prisma.message.findMany({ where: { orderId: id, direction: "OUT" }, orderBy: { createdAt: "asc" } });
    expect(msgs.map((m) => m.template)).toEqual(["reception_agreed", "ready", "delivered"]);
    expect(msgs.some((m) => m.body.includes("70.000") || m.body.includes("Tarjeta"))).toBe(false);
    // Ganancia del periodo: 200.000 − 70.000.
    const dash = (await call(b, "GET", "/dashboard")).json();
    expect(dash.repairs).toMatchObject({ price: 200000, costs: 70000, profit: 130000, withoutCosts: 0 });
  });

  it("sin precio todo sigue igual (recibido, sin cotización, aviso de recepción)", async () => {
    const b = await biz("reg-price-none");
    const r = await call(b, "POST", "/orders", body({ consent: undefined }));
    const o = await prisma.order.findFirstOrThrow({ where: { id: r.json().id }, include: { quotes: true } });
    expect([o.status, o.quotes.length, o.finalPrice]).toEqual(["RECEIVED", 0, null]);
  });

  it.each([
    ["precio en cero", { price: 0 }],
    ["precio negativo", { price: -5 }],
    ["precio con decimales", { price: 1000.5 }],
    ["precio de más de 100 millones", { price: 100_000_001 }],
    ["precio como texto", { price: "mucho" }],
    ["aceptó sin precio", { priceAccepted: true }],
  ])("rechaza: %s → 400 y no crea nada", async (n, over) => {
    const b = await biz(`reg-price-bad-${n.replace(/\W+/g, "")}`.slice(0, 40));
    const r = await call(b, "POST", "/orders", body({ consent: undefined, ...over }));
    expect(r.statusCode).toBe(400);
    expect(await prisma.order.count({ where: { tenantId: b.tenantId } })).toBe(0);
    expect(await prisma.customer.count({ where: { tenantId: b.tenantId } })).toBe(0);
  });

  it("basta con un solo nombre, sin apellido", async () => {
    const b = await biz("reg-one-name");
    const r = await call(b, "POST", "/orders", body({ customerName: "  Laura  ", consent: undefined }));
    expect(r.statusCode).toBe(201);
    const o = await prisma.order.findFirstOrThrow({ where: { id: r.json().id }, include: { customer: true } });
    expect(o.customer.fullName).toBe("Laura");
    expect((await prisma.message.findFirstOrThrow({ where: { orderId: o.id, direction: "OUT" } })).body).toContain("Hola Laura,");
  });

  it.each([
    ["sin nombre", { customerName: "  " }, "nombre del cliente"],
    ["nombre con números", { customerName: "Laura 2 Gómez" }, "sin números"],
    ["celular inválido", { customerPhone: "12345" }, "Celular inválido"],
    ["sin equipo", { deviceType: "" }, "qué equipo"],
    ["sin falla", { fault: " " }, "falla"],
    ["abono en cero", { depositAmount: 0 }, ""],
    ["abono con estado y sin monto", { depositPaid: true }, "monto del abono"],
    ["fecha en el pasado", { neededBy: "2020-01-01" }, "anterior a hoy"],
    ["fecha que no existe", { neededBy: "2026-02-30" }, "Fecha"],
    ["campo desconocido", { color: "rojo" }, ""],
  ])("rechaza: %s → 400 y no crea nada", async (n, over, msg) => {
    const b = await biz(`reg-bad-${n.replace(/\W+/g, "")}`.slice(0, 40));
    const r = await call(b, "POST", "/orders", body(over));
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toContain(msg);
    expect(await prisma.order.count({ where: { tenantId: b.tenantId } })).toBe(0);
  });

  it("el HTML en la falla se guarda como texto", async () => {
    const b = await biz("reg-html");
    const r = await call(b, "POST", "/orders", body({ fault: "<b>no enciende</b> <script>x</script>" }));
    expect(r.statusCode).toBe(201);
    expect((await prisma.order.findFirstOrThrow({ where: { id: r.json().id } })).fault).toBe("<b>no enciende</b> <script>x</script>");
  });

  it("sin sesión → 401; de solo lectura → 403; cada negocio registra en el suyo", async () => {
    expect((await call(null, "POST", "/orders", body())).statusCode).toBe(401);
    const b = await biz("reg-role");
    await prisma.user.updateMany({ where: { tenantId: b.tenantId }, data: { role: "VIEWER" } });
    expect((await call(b, "POST", "/orders", body())).statusCode).toBe(403);
    await prisma.user.updateMany({ where: { tenantId: b.tenantId }, data: { role: "OPERATOR" } });
    const r = await call(b, "POST", "/orders", body());
    expect(r.statusCode).toBe(201);
    expect((await prisma.order.findFirstOrThrow({ where: { id: r.json().id } })).tenantId).toBe(b.tenantId);
  });

  it("con el celular dice quién es el cliente: el más reciente primero, sin repetir ni mezclar negocios", async () => {
    const b = await biz("reg-tel");
    const names = async (phone: string, who: Biz | null = b) => (await call(who, "POST", "/customers/lookup", { phone })).json().names;
    expect(await names("3001234567")).toEqual([]);
    const first = await call(b, "POST", "/orders", body());
    expect(await names("300 123 4567")).toEqual(["María Fernanda Gómez"]);
    expect(await names("+573001234567")).toEqual(["María Fernanda Gómez"]);
    // Con ese nombre, el equipo queda en la misma ficha.
    await call(b, "POST", "/orders", body({ deviceType: "Nevera" }));
    expect(await prisma.customer.count({ where: { tenantId: b.tenantId } })).toBe(1);

    await call(b, "POST", "/orders", body({ customerName: "Andrés Gómez" }));
    await call(b, "POST", "/orders", body({ customerName: "andres gomez" }));
    expect(await names("3001234567")).toEqual(["andres gomez", "María Fernanda Gómez"]);

    // Un nombre corregido ya no aparece.
    const lone = await call(b, "POST", "/orders", body({ customerName: "Lura Diaz", customerPhone: "3009998877" }));
    await call(b, "PATCH", `/orders/${lone.json().id}`, { customerName: "Laura Díaz" });
    expect(await names("3009998877")).toEqual(["Laura Díaz"]);

    expect(await names("300")).toEqual([]);
    expect(await names("3001234567", await biz("reg-tel-otro"))).toEqual([]);
    expect((await call(null, "POST", "/customers/lookup", { phone: "3001234567" })).statusCode).toBe(401);
    expect(first.statusCode).toBe(201);
  });
});

describe("costos del equipo (repuestos): internos, para ver la ganancia real", () => {
  const reg = async (b: Biz, over: Record<string, unknown> = {}) => {
    const r = await call(b, "POST", "/orders", { customerName: "Camila Andrea Ruiz", customerPhone: "3002000021", deviceType: "Lavadora", fault: "No centrifuga", consent: true, ...over });
    expect(r.statusCode).toBe(201);
    return r.json().id as string;
  };

  it("agregar, ver, cambiar y quitar costos: el total y el historial siempre al día, con quién lo hizo", async () => {
    const b = await biz("cost-ok");
    const id = await reg(b);
    expect((await call(b, "GET", `/orders/${id}`)).json()).toMatchObject({ costs: [], costTotal: 0 });

    const a1 = await call(b, "POST", `/orders/${id}/costs`, { concept: "Tarjeta de control", amount: 45000 });
    expect(a1.statusCode).toBe(201);
    expect(a1.json()).toMatchObject({ concept: "Tarjeta de control", amount: 45000 });
    const a2 = await call(b, "POST", `/orders/${id}/costs`, { concept: "Domicilio del repuesto", amount: 8000 });
    expect(await prisma.expense.findFirstOrThrow({ where: { id: a1.json().id } })).toMatchObject({ orderId: id, category: "Repuestos", tenantId: b.tenantId });

    const d = (await call(b, "GET", `/orders/${id}`)).json();
    expect(d.costs.map((c: { concept: string }) => c.concept)).toEqual(["Tarjeta de control", "Domicilio del repuesto"]);
    expect(d.costTotal).toBe(53000);

    const p = await call(b, "PATCH", `/orders/${id}/costs/${a2.json().id}`, { amount: 12000 });
    expect(p.json()).toMatchObject({ concept: "Domicilio del repuesto", amount: 12000 });
    expect((await call(b, "GET", `/orders/${id}`)).json().costTotal).toBe(57000);

    expect((await call(b, "DELETE", `/orders/${id}/costs/${a1.json().id}`)).json()).toEqual({ ok: true });
    expect((await call(b, "GET", `/orders/${id}`)).json().costTotal).toBe(12000);
    expect((await call(b, "DELETE", `/orders/${id}/costs/${a1.json().id}`)).statusCode).toBe(404); // ya no existe

    const events = await prisma.orderEvent.findMany({ where: { orderId: id, type: { startsWith: "COST_" } }, orderBy: { at: "asc" } });
    expect(events.map((e) => e.type)).toEqual(["COST_ADDED", "COST_ADDED", "COST_CHANGED", "COST_REMOVED"]);
    expect(events.every((e) => e.actorId)).toBe(true);
    expect(events[0]!.note).toContain("Tarjeta de control");
  });

  it("se puede agregar en cualquier etapa, incluso ya entregado", async () => {
    const b = await biz("cost-stages");
    const id = await reg(b);
    await call(b, "POST", `/orders/${id}/prepaid`, { amount: 100000 });
    await call(b, "POST", `/orders/${id}/costs`, { concept: "Motor", amount: 30000 });
    await call(b, "POST", `/orders/${id}/status`, { to: "READY" });
    await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" });
    expect((await call(b, "POST", `/orders/${id}/costs`, { concept: "Correa que faltaba", amount: 5000 })).statusCode).toBe(201);
    expect((await call(b, "GET", `/orders/${id}`)).json().costTotal).toBe(35000);
  });

  it("el cliente nunca se entera: ningún aviso ni cotización lleva los costos", async () => {
    const b = await biz("cost-secret");
    const id = await reg(b);
    await call(b, "POST", `/orders/${id}/costs`, { concept: "Tarjeta secreta", amount: 77777 });
    await call(b, "POST", `/orders/${id}/quote`, { total: 190000 });
    await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" });
    await call(b, "POST", `/orders/${id}/status`, { to: "READY" });
    const bodies = (await prisma.message.findMany({ where: { orderId: id, direction: "OUT" } })).map((m) => m.body).join("\n");
    expect(bodies).not.toMatch(/77\.?777|Tarjeta secreta/);
    expect(await prisma.message.count({ where: { orderId: id, direction: "OUT" } })).toBe(3); // reception, quote, ready: ninguno por el costo
  });

  it.each([
    ["valor cero", { concept: "x", amount: 0 }],
    ["valor negativo", { concept: "x", amount: -5 }],
    ["valor con decimales", { concept: "x", amount: 10.5 }],
    ["valor en texto", { concept: "x", amount: "mucho" }],
    ["valor enorme", { concept: "x", amount: 100_000_001 }],
    ["sin concepto", { amount: 1000 }],
    ["concepto vacío", { concept: "   ", amount: 1000 }],
    ["concepto larguísimo", { concept: "x".repeat(121), amount: 1000 }],
    ["campo de más", { concept: "x", amount: 1000, orderId: "otro" }],
  ])("rechaza: %s", async (label, body) => {
    const b = await biz(`cost-bad-${label.replace(/\W+/g, "")}`);
    const id = await reg(b);
    const r = await call(b, "POST", `/orders/${id}/costs`, body);
    expect(r.statusCode, label).toBe(400);
    expect((await call(b, "GET", `/orders/${id}`)).json().costs).toEqual([]);
  });

  it("cambiar sin nada que cambiar se rechaza, y un costo de otro equipo no se toca", async () => {
    const b = await biz("cost-patch");
    const id = await reg(b);
    const id2 = await reg(b, { customerPhone: "3002000022" });
    const c = (await call(b, "POST", `/orders/${id}/costs`, { concept: "Resorte", amount: 9000 })).json();
    expect((await call(b, "PATCH", `/orders/${id}/costs/${c.id}`, {})).statusCode).toBe(400);
    expect((await call(b, "PATCH", `/orders/${id}/costs/${c.id}`, { amount: 0 })).statusCode).toBe(400);
    expect((await call(b, "PATCH", `/orders/${id2}/costs/${c.id}`, { amount: 1000 })).statusCode).toBe(404);
    expect((await call(b, "DELETE", `/orders/${id2}/costs/${c.id}`)).statusCode).toBe(404);
    expect((await call(b, "GET", `/orders/${id}`)).json().costTotal).toBe(9000);
  });

  it("cada negocio solo ve y toca sus costos; sin sesión 401; solo lectura 403", async () => {
    const a = await biz("cost-iso-a");
    const other = await biz("cost-iso-b");
    const id = await reg(a);
    const c = (await call(a, "POST", `/orders/${id}/costs`, { concept: "Bomba", amount: 20000 })).json();
    expect((await call(other, "POST", `/orders/${id}/costs`, { concept: "x", amount: 1000 })).statusCode).toBe(404);
    expect((await call(other, "PATCH", `/orders/${id}/costs/${c.id}`, { amount: 1 })).statusCode).toBe(404);
    expect((await call(other, "DELETE", `/orders/${id}/costs/${c.id}`)).statusCode).toBe(404);
    expect((await call(null, "POST", `/orders/${id}/costs`, { concept: "x", amount: 1000 })).statusCode).toBe(401);
    expect((await call(a, "GET", `/orders/${id}`)).json().costTotal).toBe(20000);
    await prisma.user.updateMany({ where: { tenantId: a.tenantId }, data: { role: "VIEWER" } });
    expect((await call(a, "POST", `/orders/${id}/costs`, { concept: "x", amount: 1000 })).statusCode).toBe(403);
    expect((await call(a, "DELETE", `/orders/${id}/costs/${c.id}`)).statusCode).toBe(403);
    expect((await call(a, "GET", `/orders/${id}`)).json().costTotal).toBe(20000); // ver sí puede
  });

  it("dos toques a la vez en «quitar» no dejan historial doble", async () => {
    const b = await biz("cost-double");
    const id = await reg(b);
    const c = (await call(b, "POST", `/orders/${id}/costs`, { concept: "Sensor", amount: 15000 })).json();
    await Promise.all([call(b, "DELETE", `/orders/${id}/costs/${c.id}`), call(b, "DELETE", `/orders/${id}/costs/${c.id}`)]);
    expect(await prisma.orderEvent.count({ where: { orderId: id, type: "COST_REMOVED" } })).toBe(1);
  });

  it("los gastos del mes muestran el código del equipo al que pertenecen", async () => {
    const b = await biz("cost-gastos");
    const id = await reg(b);
    await call(b, "POST", `/orders/${id}/costs`, { concept: "Polea", amount: 6000 });
    await call(b, "POST", "/expenses", { concept: "Arriendo", amount: 500000 });
    const list = (await call(b, "GET", "/expenses")).json<{ concept: string; orderCode: string | null }[]>();
    expect(list.find((e) => e.concept === "Polea")!.orderCode).toBe("A-00");
    expect(list.find((e) => e.concept === "Arriendo")!.orderCode).toBeNull();
  });

  it("contabilidad: ganancia real por equipo (precio − costos), con los sin costos señalados y lo devuelto como pérdida", async () => {
    const b = await biz("cost-profit");
    const range = `from=${dayFromNow(-1)}&to=${dayFromNow(1)}`;
    // Reparado con costos: 190.000 − 70.000
    const a = await reg(b, { customerPhone: "3002000030", deviceType: "Nevera" });
    await call(b, "POST", `/orders/${a}/quote`, { total: 190000 });
    await call(b, "POST", `/orders/${a}/quote/answer`, { kind: "APPROVE" });
    await call(b, "POST", `/orders/${a}/costs`, { concept: "Compresor", amount: 60000 });
    await call(b, "POST", `/orders/${a}/costs`, { concept: "Gas", amount: 10000 });
    await call(b, "POST", `/orders/${a}/status`, { to: "READY" });
    // Reparado sin ningún costo anotado
    const c = await reg(b, { customerPhone: "3002000031", deviceType: "Lavadora" });
    await call(b, "POST", `/orders/${c}/prepaid`, { amount: 50000 });
    await call(b, "POST", `/orders/${c}/status`, { to: "READY" });
    // Devuelto sin reparar, pero ya se había gastado algo
    const r = await reg(b, { customerPhone: "3002000032", deviceType: "Televisor" });
    await call(b, "POST", `/orders/${r}/costs`, { concept: "Pieza de prueba", amount: 15000 });
    await call(b, "POST", `/orders/${r}/status`, { to: "RETURN_READY", reason: "No tiene arreglo" });

    const d = (await call(b, "GET", `/dashboard?${range}`)).json();
    expect(d.repairs).toMatchObject({ price: 240000, costs: 85000, profit: 155000, withoutCosts: 1 });
    const by = (code: string | undefined) => d.repairs.items.find((i: { code: string }) => i.code === code);
    const codes = Object.fromEntries((await prisma.order.findMany({ where: { id: { in: [a, c, r] } } })).map((o) => [o.id, o.code]));
    expect(by(codes[a])).toMatchObject({ price: 190000, costs: 70000, profit: 120000, returned: false });
    expect(by(codes[c])).toMatchObject({ price: 50000, costs: 0, profit: 50000, returned: false });
    expect(by(codes[r])).toMatchObject({ price: 0, costs: 15000, profit: -15000, returned: true });
    // Los costos también son gastos del negocio: bajan la utilidad del periodo.
    expect(d.expenses.total).toBe(85000);
  });
});

describe("todo el flujo del equipo desde el portal", () => {
  const reg = async (b: Biz, over: Record<string, unknown> = {}) => {
    const r = await call(b, "POST", "/orders", { customerName: "Camila Andrea Ruiz", customerPhone: "3002000009", deviceType: "Lavadora", brand: "LG", fault: "No centrifuga", consent: true, ...over });
    expect(r.statusCode).toBe(201);
    return r.json().id as string;
  };
  const notices = async (id: string) => (await prisma.message.findMany({ where: { orderId: id, direction: "OUT" }, orderBy: { createdAt: "asc" } })).map((m) => m.template);
  const status = async (id: string) => (await prisma.order.findFirstOrThrow({ where: { id } })).status;

  it("registrar → cotizar → aprobar → listo → entregar, con avisos al cliente y el saldo cobrado", async () => {
    const b = await biz("flow-ok");
    const id = await reg(b, { depositAmount: 50000, depositPaid: true });

    const q = await call(b, "POST", `/orders/${id}/quote`, { total: 190000, notes: "Cambio de rodamientos" });
    expect(q.statusCode).toBe(200);
    expect(q.json()).toMatchObject({ code: "A-00", status: "QUOTE_SENT" });
    expect(await notices(id)).toEqual(["reception", "quote"]);

    const a = await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE", payNow: false });
    expect(a.json().status).toBe("IN_REPAIR");
    expect(await prisma.order.findFirstOrThrow({ where: { id } })).toMatchObject({ finalPrice: 190000, payNow: false });
    expect(await notices(id)).toEqual(["reception", "quote"]); // aprobar no avisa al cliente

    expect((await call(b, "POST", `/orders/${id}/status`, { to: "READY" })).json().status).toBe("READY");
    expect((await notices(id)).at(-1)).toBe("ready");
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" })).json().status).toBe("DELIVERED");
    expect((await notices(id)).at(-1)).toBe("delivered");

    const pay = await prisma.payment.findMany({ where: { orderId: id }, orderBy: { paidAt: "asc" } });
    expect(pay.map((p) => [p.kind, p.amount])).toEqual([["DEPOSIT", 50000], ["BALANCE", 140000]]);
    // Todo queda con quién lo hizo.
    const events = await prisma.orderEvent.findMany({ where: { orderId: id } });
    expect(events.filter((e) => e.type === "STATUS_CHANGE" && e.toStatus !== "RECEIVED").every((e) => e.actorId)).toBe(true);
    expect((await call(b, "GET", `/orders/${id}`)).json().quotes[0]).toMatchObject({ version: 1, total: 190000, status: "APPROVED", notes: "Cambio de rodamientos" });
  });

  it("si la reparación ya estaba pagada se salta la cotización: pasa a reparación sin avisar y al entregar no queda saldo", async () => {
    const b = await biz("flow-prepaid");
    const id = await reg(b, { depositAmount: 50000, depositPaid: true });
    const r = await call(b, "POST", `/orders/${id}/prepaid`, { amount: 190000 });
    expect(r.statusCode).toBe(200);
    expect(r.json().status).toBe("IN_REPAIR");
    expect(await notices(id)).toEqual(["reception"]); // saltarse la cotización no avisa al cliente
    expect(await prisma.order.findFirstOrThrow({ where: { id } })).toMatchObject({ finalPrice: 190000, payNow: true });
    expect(await prisma.quote.count({ where: { orderId: id } })).toBe(0);
    // El abono ya recibido cuenta: solo se registra lo que faltaba.
    expect((await prisma.payment.findMany({ where: { orderId: id }, orderBy: { paidAt: "asc" } })).map((p) => p.amount)).toEqual([50000, 140000]);
    const ev = await prisma.orderEvent.findFirstOrThrow({ where: { orderId: id, toStatus: "IN_REPAIR" } });
    expect(ev.actorId).toBeTruthy();
    expect(ev.note).toContain("pagada por adelantado");
    await call(b, "POST", `/orders/${id}/status`, { to: "READY" });
    expect((await notices(id)).at(-1)).toBe("ready");
    await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" });
    expect((await prisma.payment.findMany({ where: { orderId: id } })).reduce((sum, p) => sum + p.amount, 0)).toBe(190000); // nada más que cobrar
  });

  it("saltar la cotización: valida el monto y la etapa, reemplaza la cotización enviada y respeta al negocio y al rol", async () => {
    const b = await biz("flow-prepaid-bad");
    const id = await reg(b);
    for (const amount of [0, -5, 1.5, "mucho"]) expect((await call(b, "POST", `/orders/${id}/prepaid`, { amount })).statusCode, String(amount)).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/prepaid`, { amount: 100, extra: 1 })).statusCode).toBe(400);
    expect(await status(id)).toBe("RECEIVED");

    await call(b, "POST", `/orders/${id}/quote`, { total: 90000 });
    expect((await call(b, "POST", `/orders/${id}/prepaid`, { amount: 120000 })).json().status).toBe("IN_REPAIR");
    expect((await prisma.quote.findFirstOrThrow({ where: { orderId: id } })).status).toBe("SUPERSEDED");
    // Ya en reparación no se puede volver a saltar.
    expect((await call(b, "POST", `/orders/${id}/prepaid`, { amount: 120000 })).statusCode).toBe(400);

    const other = await biz("flow-prepaid-other");
    const id2 = await reg(b, { customerPhone: "3002000011" });
    expect((await call(other, "POST", `/orders/${id2}/prepaid`, { amount: 1000 })).statusCode).toBe(404);
    expect((await call(b, "POST", `/orders/zzz/prepaid`, { amount: 1000 })).statusCode).toBe(404);
    expect(await status(id2)).toBe("RECEIVED");
  });

  it("saltar la cotización no puede ser por menos de lo ya cobrado", async () => {
    const b = await biz("flow-prepaid-less");
    const id = await reg(b, { depositAmount: 80000, depositPaid: true });
    const r = await call(b, "POST", `/orders/${id}/prepaid`, { amount: 50000 });
    expect(r.statusCode).toBe(400);
    expect(await status(id)).toBe("RECEIVED");
  });

  it("si el cliente rechaza, queda para devolver sin reparar y entregarlo no cobra nada", async () => {
    const b = await biz("flow-reject");
    const id = await reg(b);
    await call(b, "POST", `/orders/${id}/quote`, { total: 100000 });
    const r = await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "REJECT", reason: "Le pareció caro" });
    expect(r.json().status).toBe("RETURN_READY");
    expect((await notices(id)).at(-1)).toBe("return_rejected");
    expect((await prisma.order.findFirstOrThrow({ where: { id } })).returnReason).toBe("Le pareció caro");
    await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" });
    expect(await prisma.payment.count({ where: { orderId: id } })).toBe(0);
  });

  it("devolver sin reparar exige el motivo y se puede desde la revisión o desde la reparación", async () => {
    const b = await biz("flow-return");
    const id = await reg(b);
    const no = await call(b, "POST", `/orders/${id}/status`, { to: "RETURN_READY" });
    expect(no.statusCode).toBe(400);
    expect(no.json().error).toContain("motivo");
    const ok = await call(b, "POST", `/orders/${id}/status`, { to: "RETURN_READY", reason: "El repuesto no se consigue" });
    expect(ok.json().status).toBe("RETURN_READY");
    expect((await notices(id)).at(-1)).toBe("return_unrepairable");
    expect((await prisma.message.findFirstOrThrow({ where: { orderId: id, template: "return_unrepairable" } })).body).toContain("el repuesto no se consigue");

    const id2 = await reg(b, { customerPhone: "3002000010" });
    await call(b, "POST", `/orders/${id2}/quote`, { total: 100000 });
    await call(b, "POST", `/orders/${id2}/quote/answer`, { kind: "APPROVE" });
    expect((await call(b, "POST", `/orders/${id2}/status`, { to: "RETURN_READY", reason: "No tiene arreglo" })).json().status).toBe("RETURN_READY");
  });

  it("cotizar de nuevo en reparación pide una nueva aprobación (versión 2)", async () => {
    const b = await biz("flow-requote");
    const id = await reg(b);
    await call(b, "POST", `/orders/${id}/quote`, { total: 100000 });
    await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" });
    const again = await call(b, "POST", `/orders/${id}/quote`, { total: 180000 });
    expect(again.json().status).toBe("QUOTE_SENT");
    expect((await notices(id)).at(-1)).toBe("quote_updated");
    const quotes = (await call(b, "GET", `/orders/${id}`)).json().quotes;
    expect(quotes.map((x: { version: number; status: string }) => [x.version, x.status])).toEqual([[1, "APPROVED"], [2, "SENT"]]);
  });

  it("el abono se registra, se corrige y se marca recibido o pendiente (el dinero cuadra siempre)", async () => {
    const b = await biz("flow-deposit");
    const id = await reg(b);
    expect((await call(b, "PATCH", `/orders/${id}/deposit`, {})).statusCode).toBe(400);
    expect((await call(b, "PATCH", `/orders/${id}/deposit`, { amount: 0 })).statusCode).toBe(400);
    expect((await call(b, "PATCH", `/orders/${id}/deposit`, { paid: true })).statusCode).toBe(400); // sin monto no hay abono
    await call(b, "PATCH", `/orders/${id}/deposit`, { amount: 40000, paid: false });
    expect(await prisma.payment.count({ where: { orderId: id } })).toBe(0);
    await call(b, "PATCH", `/orders/${id}/deposit`, { paid: true });
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: id } })).amount).toBe(40000);
    await call(b, "PATCH", `/orders/${id}/deposit`, { amount: 60000 });
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: id } })).amount).toBe(60000);
    await call(b, "PATCH", `/orders/${id}/deposit`, { paid: false });
    expect(await prisma.payment.count({ where: { orderId: id } })).toBe(0);
    expect((await prisma.orderEvent.findFirstOrThrow({ where: { orderId: id, type: "DEPOSIT_CHANGE" }, orderBy: { at: "desc" } })).actorId).not.toBeNull();
  });

  it("lo que no corresponde a la etapa se rechaza con 400 y no cambia nada", async () => {
    const b = await biz("flow-bad");
    const id = await reg(b);
    expect((await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" })).statusCode).toBe(400); // aún sin cotización
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "READY" })).statusCode).toBe(400); // no está en reparación
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" })).statusCode).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "RECYCLED" })).statusCode).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/quote`, { total: 0 })).statusCode).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/quote`, { total: -5 })).statusCode).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/quote`, { total: 1.5 })).statusCode).toBe(400);
    expect((await call(b, "POST", `/orders/${id}/quote`, { total: 10, extra: 1 })).statusCode).toBe(400);
    expect(await status(id)).toBe("RECEIVED");
    expect(await prisma.quote.count({ where: { orderId: id } })).toBe(0);
    // Un equipo ya entregado no se mueve más.
    await call(b, "POST", `/orders/${id}/status`, { to: "RETURN_READY", reason: "Sin arreglo" });
    await call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" });
    expect((await call(b, "POST", `/orders/${id}/status`, { to: "READY" })).statusCode).toBe(400);
  });

  it("dos toques seguidos al mismo botón no cobran ni avisan dos veces", async () => {
    const b = await biz("flow-double");
    const id = await reg(b);
    await call(b, "POST", `/orders/${id}/quote`, { total: 100000 });
    await call(b, "POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" });
    await call(b, "POST", `/orders/${id}/status`, { to: "READY" });
    const [x, y] = await Promise.all([call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" }), call(b, "POST", `/orders/${id}/status`, { to: "DELIVERED" })]);
    expect([x.statusCode, y.statusCode].sort()).toEqual([200, 400]);
    expect(await prisma.payment.count({ where: { orderId: id, kind: "BALANCE" } })).toBe(1);
    expect((await notices(id)).filter((t) => t === "delivered")).toHaveLength(1);
  });

  it("cada negocio solo mueve sus equipos; sin sesión 401; solo lectura 403", async () => {
    const a = await biz("flow-iso-a");
    const other = await biz("flow-iso-b");
    const id = await reg(a);
    const attempts: [("POST" | "PATCH"), string, unknown][] = [
      ["POST", `/orders/${id}/quote`, { total: 1000 }],
      ["POST", `/orders/${id}/quote/answer`, { kind: "APPROVE" }],
      ["POST", `/orders/${id}/status`, { to: "RETURN_READY", reason: "No sirve" }],
      ["PATCH", `/orders/${id}/deposit`, { amount: 1000 }],
    ];
    for (const [m, url, body] of attempts) {
      expect((await call(other, m, url, body)).statusCode, `${m} ${url} de otro negocio`).toBe(404);
      expect((await call(null, m, url, body)).statusCode, `${m} ${url} sin sesión`).toBe(401);
    }
    await prisma.user.updateMany({ where: { tenantId: a.tenantId }, data: { role: "VIEWER" } });
    for (const [m, url, body] of attempts) expect((await call(a, m, url, body)).statusCode, `${m} ${url} solo lectura`).toBe(403);
    expect(await status(id)).toBe("RECEIVED");
  });
});
