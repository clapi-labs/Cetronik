import { describe, expect, it } from "vitest";
import { FREE_ATTEMPTS, LoginThrottle, MAX_LOCK_MS } from "./loginThrottle.js";
import { passwordProblem } from "./password.js";

describe("bloqueo progresivo por usuario", () => {
  it("deja intentar FREE_ATTEMPTS veces y luego bloquea 1 minuto", () => {
    const t = new LoginThrottle();
    const now = 1_000_000;
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) t.fail("u", now);
    expect(t.retryAfter("u", now)).toBe(0);
    t.fail("u", now);
    expect(t.retryAfter("u", now)).toBe(60_000);
    expect(t.retryAfter("u", now + 60_000)).toBe(0);
    expect(t.retryAfter("otro", now)).toBe(0);
  });
  it("duplica la espera con cada fallo extra, con tope de 15 minutos", () => {
    const t = new LoginThrottle();
    const now = 1_000_000;
    for (let i = 0; i < FREE_ATTEMPTS + 1; i++) t.fail("u", now);
    expect(t.retryAfter("u", now)).toBe(120_000);
    for (let i = 0; i < 20; i++) t.fail("u", now);
    expect(t.retryAfter("u", now)).toBe(MAX_LOCK_MS);
  });
  it("un login correcto reinicia el contador", () => {
    const t = new LoginThrottle();
    for (let i = 0; i < FREE_ATTEMPTS; i++) t.fail("u", 0);
    t.succeed("u");
    expect(t.retryAfter("u", 0)).toBe(0);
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
