import { describe, expect, it } from "vitest";
import { looksLikeTemplate, parseTemplate, TEMPLATE, validateRecord } from "./template.js";

const TODAY = "2026-12-04"; // viernes

const full = `Nombre: María Fernanda Gómez
Celular: 300 123 4567
Equipo: Lavadora
Marca: Samsung
Modelo: WA90
Falla: No centrifuga y hace ruido
Accesorios: Manguera y tapa
Lo trae: Pedro Ruiz 310 987 6543
Abono: 50 mil recibido
Para cuándo: mañana
Autorizó datos: sí`;

describe("parseTemplate", () => {
  it("la plantilla vacía que se le envía a Daniel se reconoce y no trae datos", () => {
    expect(looksLikeTemplate(TEMPLATE)).toBe(true);
    const { records } = parseTemplate(TEMPLATE);
    expect(records).toHaveLength(1);
    expect(validateRecord(records[0]!, TODAY).errors.length).toBeGreaterThan(3);
  });
  it("lee un registro completo", () => {
    const { records, unknown } = parseTemplate(full);
    expect(unknown).toEqual([]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ name: "María Fernanda Gómez", phone: "300 123 4567", type: "Lavadora", needed: "mañana", consent: "sí" });
    const { value, errors } = validateRecord(records[0]!, TODAY);
    expect(errors).toEqual([]);
    expect(value).toMatchObject({
      name: "María Fernanda Gómez",
      phone: "+573001234567",
      type: "Lavadora",
      brand: "Samsung",
      model: "WA90",
      fault: "No centrifuga y hace ruido",
      accessories: "Manguera y tapa",
      byName: "Pedro Ruiz",
      byPhone: "+573109876543",
      depositAmount: 50000,
      depositPaid: true,
      neededBy: "2026-12-05",
      consent: true,
    });
  });
  it("acepta sinónimos, mayúsculas, tildes y espacios de más", () => {
    const { records } = parseTemplate("  CLIENTE : Ana Torres\nTeléfono:3001000001\nTipo: Nevera\nProblema: no enfría\nautorizo datos: SI");
    expect(validateRecord(records[0]!, TODAY).errors).toEqual([]);
  });
  it("varios equipos en un solo mensaje, con o sin separadores", () => {
    const text = `${full}\n\n---\nNombre: Luis Díaz\nCelular: 3001000002\nEquipo: Nevera\nFalla: No enfría\nAutorizó datos: sí\n\nNombre: Sara Gómez\nCelular: 3205551122\nEquipo: TV\nFalla: No enciende\nAutorizó datos: sí`;
    const { records } = parseTemplate(text);
    expect(records.map((r) => r.name)).toEqual(["María Fernanda Gómez", "Luis Díaz", "Sara Gómez"]);
    expect(records.every((r) => validateRecord(r, TODAY).errors.length === 0)).toBe(true);
  });
  it("una línea sin «:» continúa el valor anterior", () => {
    const { records } = parseTemplate("Nombre: Ana Torres\nCelular: 3001000001\nEquipo: Nevera\nFalla: no enfría y\nademás gotea\nAutorizó datos: sí");
    expect(records[0]!.fault).toBe("no enfría y además gotea");
  });
  it("claves desconocidas se avisan en vez de descartarse en silencio", () => {
    const { unknown } = parseTemplate("Nombre: Ana Torres\nColor: azul\nPeso: 20");
    expect(unknown).toEqual(["Color", "Peso"]);
  });
  it("máximo 10 registros y nada raro con texto vacío", () => {
    const many = Array.from({ length: 15 }, (_, i) => `Nombre: Ana Torres ${"x".repeat(i)}\nCelular: 3001000001`).join("\n");
    expect(parseTemplate(many).records).toHaveLength(10);
    expect(parseTemplate("").records).toEqual([]);
    expect(looksLikeTemplate("A-11 listo")).toBe(false);
  });
});

describe("validateRecord", () => {
  const base = { name: "Ana Torres", phone: "3001000001", type: "Nevera", fault: "No enfría", consent: "sí" };
  it("mínimo válido: los opcionales quedan vacíos", () => {
    const { value, errors } = validateRecord(base, TODAY);
    expect(errors).toEqual([]);
    expect(value).toMatchObject({ brand: undefined, model: undefined, accessories: undefined, byName: undefined, depositAmount: undefined, neededBy: undefined });
  });
  it("valores vacíos o «-» en lo opcional no estorban", () => {
    const { errors } = validateRecord({ ...base, brand: "", model: "-", accessories: "ninguno", by: "el mismo cliente", deposit: "-", needed: "sin" }, TODAY);
    expect(errors).toEqual([]);
  });
  it("devuelve todos los problemas juntos", () => {
    const { errors, value } = validateRecord({ name: "Ana", phone: "123", type: "", fault: "", consent: "tal vez" }, TODAY);
    expect(value).toBeUndefined();
    expect(errors).toHaveLength(5);
    expect(errors.join("|")).toMatch(/Nombre.*Celular.*Equipo.*Falla.*Autorizó/);
  });
  it.each([
    ["Ana 123 Torres", "Nombre"],
    ["3001234567", "Nombre"],
  ])("nombre inválido %j", (n, hint) => expect(validateRecord({ ...base, name: n }, TODAY).errors[0]).toContain(hint));
  it.each(["2001234567", "30012345", "abc"])("celular inválido %j", (phone) => expect(validateRecord({ ...base, phone }, TODAY).errors.join()).toContain("Celular"));
  it("abono: monto y estado obligatorios juntos", () => {
    expect(validateRecord({ ...base, deposit: "50 mil recibido" }, TODAY).value).toMatchObject({ depositAmount: 50000, depositPaid: true });
    expect(validateRecord({ ...base, deposit: "30.000 pendiente" }, TODAY).value).toMatchObject({ depositAmount: 30000, depositPaid: false });
    expect(validateRecord({ ...base, deposit: "50 mil" }, TODAY).errors.join()).toContain("recibido");
    expect(validateRecord({ ...base, deposit: "recibido" }, TODAY).errors.join()).toContain("monto");
    expect(validateRecord({ ...base, deposit: "mucho" }, TODAY).errors.join()).toContain("monto");
  });
  it("fecha: pasada o ilegible se rechaza", () => {
    expect(validateRecord({ ...base, needed: "viernes" }, TODAY).value?.neededBy).toBe("2026-12-04");
    expect(validateRecord({ ...base, needed: "2020-01-01" }, TODAY).errors.join()).toContain("anterior a hoy");
    expect(validateRecord({ ...base, needed: "pronto" }, TODAY).errors.join()).toContain("No entendí la fecha");
  });
  it("autorización: sí, no, o ausente", () => {
    expect(validateRecord(base, TODAY).value?.consent).toBe(true);
    expect(validateRecord({ ...base, consent: "no" }, TODAY).value?.consent).toBe(false);
    expect(validateRecord({ ...base, consent: undefined }, TODAY).value?.consent).toBeNull();
    expect(validateRecord({ ...base, consent: "" }, TODAY).value?.consent).toBeNull();
  });
  it("lo trae sin celular o con celular inválido", () => {
    expect(validateRecord({ ...base, by: "Pedro Ruiz" }, TODAY).value).toMatchObject({ byName: "Pedro Ruiz", byPhone: undefined });
  });
});
