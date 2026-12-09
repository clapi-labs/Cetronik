import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { FREE_ATTEMPTS, LoginThrottle, MAX_LOCK_MS } from "./loginThrottle.js";
import { passwordProblem } from "./password.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let n = 0;
const user = () => `thr_${suffix}_${++n}`;
afterAll(async () => {
  await prisma.loginAttempt.deleteMany({ where: { username: { startsWith: `thr_${suffix}` } } });
  await prisma.$disconnect();
});

describe("bloqueo progresivo por usuario", () => {
  it("deja intentar FREE_ATTEMPTS veces y luego bloquea 1 minuto", async () => {
    const t = new LoginThrottle(prisma);
    const [u, otro] = [user(), user()];
    // Hora real, no una de 1970: la limpieza de filas viejas que dispara otra prueba en paralelo (con la hora real)
    // borraría a mitad de la prueba los fallos «antiguos» y el contador volvería a empezar.
    const now = Date.now();
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) await t.fail(u, now);
    expect(await t.retryAfter(u, now)).toBe(0);
    await t.fail(u, now);
    expect(await t.retryAfter(u, now)).toBe(60_000);
    expect(await t.retryAfter(u, now + 60_000)).toBe(0);
    expect(await t.retryAfter(otro, now)).toBe(0);
  });
  it("duplica la espera con cada fallo extra, con tope de 15 minutos", async () => {
    const t = new LoginThrottle(prisma);
    const u = user();
    // Hora real, no una de 1970: la limpieza de filas viejas que dispara otra prueba en paralelo (con la hora real)
    // borraría a mitad de la prueba los fallos «antiguos» y el contador volvería a empezar.
    const now = Date.now();
    for (let i = 0; i < FREE_ATTEMPTS + 1; i++) await t.fail(u, now);
    expect(await t.retryAfter(u, now)).toBe(120_000);
    for (let i = 0; i < 20; i++) await t.fail(u, now);
    expect(await t.retryAfter(u, now)).toBe(MAX_LOCK_MS);
  });
  it("un login correcto reinicia el contador", async () => {
    const t = new LoginThrottle(prisma);
    const u = user();
    for (let i = 0; i < FREE_ATTEMPTS; i++) await t.fail(u);
    await t.succeed(u);
    expect(await t.retryAfter(u)).toBe(0);
  });
  it("el bloqueo sobrevive a un reinicio: otra instancia sobre la misma base lo ve", async () => {
    const u = user();
    const now = Date.now();
    const antes = new LoginThrottle(prisma);
    for (let i = 0; i < FREE_ATTEMPTS; i++) await antes.fail(u, now);
    const despues = new LoginThrottle(new PrismaClient()); // «reiniciada»: objeto nuevo y conexión nueva
    expect(await despues.retryAfter(u, now)).toBeGreaterThan(0);
  });
  it("los fallos de hace más de una hora se olvidan", async () => {
    const t = new LoginThrottle(prisma);
    const u = user();
    const now = Date.now();
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) await t.fail(u, now - 2 * 3_600_000);
    await t.fail(u, now); // sería el 5.º, pero los anteriores ya caducaron
    expect(await t.retryAfter(u, now)).toBe(0);
  });
  it("intentos simultáneos no se pierden", async () => {
    const t = new LoginThrottle(prisma);
    const u = user();
    const now = Date.now();
    await Promise.all(Array.from({ length: FREE_ATTEMPTS }, () => t.fail(u, now)));
    expect(await t.retryAfter(u, now)).toBeGreaterThan(0);
  });
});

describe("política de contraseñas", () => {
  it.each([
    ["corta", "abc123", /al menos 12/],
    ["con el usuario", "mi-usuario-cetro-2027", /usuario/],
    ["con el negocio", "Taller-CETRONIK-2027", /negocio/],
    ["repetitiva", "abababababababab", /repite/],
  ])("rechaza una %s", (_n, pw, msg) => expect(passwordProblem(pw, "usuario")).toMatch(msg));
  it("acepta una frase larga", () => expect(passwordProblem("lavadora azul de los martes", "cetronik")).toBeNull());
});
