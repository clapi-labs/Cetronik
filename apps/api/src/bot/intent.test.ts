import { describe, expect, it } from "vitest";
import { instructionLines, parseInstruction, type Intent } from "./intent.js";

const TODAY = "2026-12-04"; // viernes
const ok = (line: string) => {
  const r = parseInstruction(line, TODAY);
  if ("error" in r) throw new Error(`${line} → ${r.error}`);
  return r.instructions;
};
const one = (line: string): Intent => {
  const ins = ok(line);
  expect(ins).toHaveLength(1);
  return ins[0]!.intent;
};
const err = (line: string) => {
  const r = parseInstruction(line, TODAY);
  if (!("error" in r)) throw new Error(`${line} debía fallar`);
  return r.error;
};

describe("cotización", () => {
  it.each([
    ["para el equipo A-11 la cotización es de 190000", 190000],
    ["A-11 cotización 190.000", 190000],
    ["a11 la cotizacion es de $190.000", 190000],
    ["A-11 cotizar 190 mil", 190000],
    ["a-1 el precio es 85k", 85000],
    ["La cotización del A-11 son 1,5 millones", 1500000],
  ])("%s → total %i", (line, total) => expect(one(line)).toEqual({ kind: "quote", labor: total, parts: 0 }));

  it("con mano de obra y repuestos", () => {
    expect(one("A-11 cotización mano de obra 120 mil repuestos 70 mil")).toEqual({ kind: "quote", labor: 120000, parts: 70000 });
    expect(one("A-11 cotización: repuestos 60.000, mano de obra 90.000")).toEqual({ kind: "quote", labor: 90000, parts: 60000 });
    expect(one("A-11 cotización mano de obra 80000 repuestos sin")).toEqual({ kind: "quote", labor: 80000, parts: 0 });
  });
  it("sin monto, con varios montos o con varios equipos pide corregir", () => {
    expect(err("A-11 cotización")).toContain("De cuánto");
    expect(err("A-11 cotización 100 mil o 200 mil")).toContain("varios montos");
    expect(err("A-11 y A-12 cotización 100 mil")).toContain("de a un equipo");
    expect(err("A-11 cotización mano de obra xyz")).toContain("No entendí el monto");
  });
  it("el número del código no se confunde con el monto", () => {
    expect(one("A-11 cotización 190000")).toMatchObject({ labor: 190000 });
  });
});

describe("etapas", () => {
  it.each([
    ["A-11 el cliente aprobó la cotización", "approve"],
    ["A-11 aceptó", "approve"],
    ["el cliente del A-11 dijo que sí", "approve"],
    ["A-11 el cliente rechazó", "reject"],
    ["A-11 no aceptó la cotización", "reject"],
    ["A-11 listo", "ready"],
    ["A-11 quedó reparado", "ready"],
    ["ya terminé el A-11", "ready"],
    ["A-11 entregado", "deliver"],
    ["entregué el A-11", "deliver"],
    ["el cliente recogió el A-11", "deliver"],
  ])("%s → %s", (line, kind) => expect(one(line)).toMatchObject({ kind }));

  it("rechazo gana sobre aprobar y sobre cotización", () => {
    expect(one("A-11 el cliente no aprobó la cotización")).toMatchObject({ kind: "reject" });
  });
  it("varios equipos a la vez con la misma acción", () => {
    expect(ok("A-11 y A-12 listos").map((i) => [i.code, i.intent.kind])).toEqual([["A-11", "ready"], ["A-12", "ready"]]);
    expect(ok("entregados A-01, a-02 y B-10").map((i) => i.code)).toEqual(["A-01", "A-02", "B-10"]);
  });
  it("listo y entregado juntos es ambiguo", () => {
    expect(err("A-11 listo y entregado")).toContain("separados");
  });
  it("sin código o sin acción pide aclarar", () => {
    expect(err("la cotización es de 190000")).toContain("código del equipo");
    expect(err("hola cómo vas")).toContain("código del equipo");
    expect(err("A-11 buenos días")).toContain("No entendí qué pasó");
  });
});

describe("devolver, abono y fecha", () => {
  it("devolver sin reparar con motivo", () => {
    expect(one("A-11 devolver sin reparar, el repuesto no se consigue")).toEqual({ kind: "return", reason: "el repuesto no se consigue" });
    expect(one("A-11 sin reparar: no tiene arreglo")).toMatchObject({ kind: "return" });
    expect(err("A-11 devolver sin reparar")).toContain("motivo");
  });
  it("abono", () => {
    expect(one("A-11 abono 50 mil recibido")).toEqual({ kind: "deposit", amount: 50000, paid: true });
    expect(one("A-11 abono de $30.000 pendiente")).toEqual({ kind: "deposit", amount: 30000, paid: false });
    expect(one("A-11 abono recibido")).toEqual({ kind: "deposit", amount: undefined, paid: true });
    expect(err("A-11 abono 50 mil")).toContain("recibido");
    expect(err("A-11 abono")).toContain("De cuánto");
    expect(err("A-11 abono 50 mil y 60 mil recibido")).toContain("varios montos");
  });
  it("fecha límite", () => {
    expect(one("A-11 lo necesita para el viernes")).toEqual({ kind: "needed", day: "2026-12-04" });
    expect(one("A-11 fecha límite mañana")).toEqual({ kind: "needed", day: "2026-12-05" });
    expect(one("A-11 urgente para el 25/12")).toEqual({ kind: "needed", day: "2026-12-25" });
    expect(one("A-11 quitar fecha límite")).toEqual({ kind: "needed", day: null });
    expect(err("A-11 lo necesita pronto")).toContain("No entendí la fecha");
  });
});

describe("líneas", () => {
  it("una instrucción por línea, máximo 10", () => {
    expect(instructionLines("A-11 listo\n\n  A-12 entregado \r\nA-13 abono 5 mil recibido")).toHaveLength(3);
    expect(instructionLines(Array.from({ length: 30 }, (_, i) => `A-${i} listo`).join("\n"))).toHaveLength(10);
  });
});

describe("cotización desglosada: cada monto con su etiqueta", () => {
  it("entiende el monto antes o después de la etiqueta", () => {
    expect(one("A-11 cotización 90 mil de mano de obra y 20 mil de repuestos")).toEqual({ kind: "quote", labor: 90000, parts: 20000 });
    expect(one("A-11 cotización 20 mil de mano de obra, repuestos 50 mil")).toEqual({ kind: "quote", labor: 20000, parts: 50000 });
    expect(one("A-11 cotización mano de obra 90 mil y 20 mil de repuestos")).toEqual({ kind: "quote", labor: 90000, parts: 20000 });
    expect(one("A-11 cotización mano de obra 90 mil sin repuestos")).toEqual({ kind: "quote", labor: 90000, parts: 0 });
  });
  it.each([
    "A-11 cotización 190000, repuestos 30000", // antes descartaba los 190000
    "A-11 cotización mano de obra repuestos 50 mil",
    "A-11 cotización mano de obra 90 mil repuestos 20 mil y repuestos 5 mil",
  ])("si no hay una sola lectura posible, pregunta: %s", (line) => {
    expect(parseInstruction(line, "2026-12-10")).toHaveProperty("error");
  });
});
