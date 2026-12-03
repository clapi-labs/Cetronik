import { describe, expect, it } from "vitest";
import { cleanText, isSkip, parseDay, parseMoney, parseOrderCode, parseYesNo, splitNameAndPhone } from "./parse.js";

describe("parseMoney", () => {
  it.each([
    ["150000", 150000],
    ["150.000", 150000],
    ["150,000", 150000],
    ["$150.000", 150000],
    ["$ 1.250.000", 1250000],
    ["150 mil", 150000],
    ["150mil", 150000],
    ["150k", 150000],
    ["80 MIL pesos", 80000],
    ["1,5 millones", 1500000],
    ["2 millones", 2000000],
    ["  50000  ", 50000],
  ])("%s → %i", (text, value) => expect(parseMoney(text)).toBe(value));

  it.each(["", "abc", "0", "-5000", "12.5", "mil", "1.2.3", "50 000 000 000", "$", "cincuenta mil", "9".repeat(30)])("rechaza %j", (text) =>
    expect(parseMoney(text)).toBeNull(),
  );
});

describe("parseYesNo / isSkip", () => {
  it.each(["sí", "Si", "SI", "s", "claro", "ok", "dale", "Listo!", "confirmar"])("%s es sí", (t) => expect(parseYesNo(t)).toBe(true));
  it.each(["no", "NO", "n", "nop", "cancelar"])("%s es no", (t) => expect(parseYesNo(t)).toBe(false));
  it.each(["", "quizás", "tal vez"])("%j no es ni sí ni no", (t) => expect(parseYesNo(t)).toBeNull());
  it.each(["-", "omitir", "Ninguno", "ninguna", "NADA", "sin", "n/a", "no", "no tiene"])("%s se omite", (t) => expect(isSkip(t)).toBe(true));
  it.each(["Samsung", "ninguno de los dos", ""])("%j no se omite", (t) => expect(isSkip(t)).toBe(false));
});

describe("parseDay (hoy = viernes 2026-12-04)", () => {
  const today = "2026-12-04";
  it.each([
    ["hoy", "2026-12-04"],
    ["Hoy", "2026-12-04"],
    ["mañana", "2026-12-05"],
    ["manana", "2026-12-05"],
    ["pasado mañana", "2026-12-06"],
    ["viernes", "2026-12-04"],
    ["el viernes", "2026-12-04"],
    ["para el sábado", "2026-12-05"],
    ["lunes", "2026-12-07"],
    ["jueves", "2026-12-10"],
    ["en 3 días", "2026-12-07"],
    ["en 1 dia", "2026-12-05"],
    ["25/12", "2026-12-25"],
    ["5/12", "2026-12-05"],
    ["25-12-2026", "2026-12-25"],
    ["25/12/27", "2027-12-25"],
    ["2026-12-30", "2026-12-30"],
    ["3/1", "2027-01-03"],
  ])("%s → %s", (text, day) => expect(parseDay(text, today)).toBe(day));

  it.each(["", "pronto", "cuando pueda", "32 de enero", "viernes que viene"])("no entiende %j", (t) => expect(parseDay(t, today)).toBeNull());

  it("devuelve fechas imposibles tal cual para que el servicio las rechace", () => {
    expect(parseDay("31/02", today)).toBe("2027-02-31");
  });
});

describe("parseOrderCode", () => {
  it.each([
    ["A-05", "A-05"],
    ["a-5", "A-05"],
    ["a5", "A-05"],
    ["a 05", "A-05"],
    [" z-99 ", "Z-99"],
    ["B00", "B-00"],
  ])("%s → %s", (t, c) => expect(parseOrderCode(t)).toBe(c));
  it.each(["", "AA-01", "A-123", "5", "A-", "hola", "A-0 1 2"])("rechaza %j", (t) => expect(parseOrderCode(t)).toBeNull());
});

describe("cleanText / splitNameAndPhone", () => {
  it("limpia espacios y recorta", () => {
    expect(cleanText("  hola \n  mundo  ")).toBe("hola mundo");
    expect(cleanText("x".repeat(500), 10)).toHaveLength(10);
  });
  it("separa nombre y celular en cualquier orden", () => {
    expect(splitNameAndPhone("Pedro Ruiz 300 123 4567")).toEqual({ name: "Pedro Ruiz", phone: "3001234567" });
    expect(splitNameAndPhone("3109876543 Marta Díaz")).toEqual({ name: "Marta Díaz", phone: "3109876543" });
    expect(splitNameAndPhone("+57 320-555-1122 Juan")).toEqual({ name: "Juan", phone: "3205551122" });
  });
  it("sin celular deja solo el nombre", () => {
    expect(splitNameAndPhone("  la vecina  ")).toEqual({ name: "la vecina", phone: null });
  });
});
