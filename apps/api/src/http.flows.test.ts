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
      ["GET", "/conversations"], ["GET", "/conversations/needs-help"], ["GET", "/conversations/abc"], ["POST", "/conversations/abc"], ["POST", "/conversations/abc/messages"],
      ["GET", "/dashboard"], ["GET", "/expenses"], ["POST", "/expenses"], ["DELETE", "/expenses/abc"],
    ];
    for (const [m, u] of routes) {
      const r = await app.inject({ method: m as never, url: u, payload: m === "GET" || m === "DELETE" ? undefined : ({} as never) });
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
  const list = async (qs = "") => (await call(b, "GET", `/orders${qs}`)).json() as { id: string; code: string; status: string; deviceType: string }[];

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
    const rows = (await call(b, "GET", "/orders")).json() as { id: string; urgency: string | null; neededBy: string | null }[];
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
