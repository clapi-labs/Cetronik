import { describe, expect, it } from "vitest";
import { nextAvailableCode, nextCode, normalizeCode } from "./orderCode.js";
import { normalizeColombianMobile, normalizePhone } from "./phone.js";
import { canTransition, isAwaitingPickup } from "./orderStatus.js";
import { isWithinBusinessHours, nextBusinessWindow } from "./businessHours.js";
import { pickupReminders, quoteReminderTimes } from "./reminders.js";

// Fechas en hora de Colombia (UTC-5) para que las pruebas se lean fácil.
const co = (iso: string) => new Date(`${iso}-05:00`);

describe("código de orden", () => {
  it("empieza en A-00 y sigue en secuencia", () => {
    expect(nextCode(null)).toBe("A-00");
    expect(nextCode("A-00")).toBe("A-01");
    expect(nextCode("A-99")).toBe("B-00");
  });
  it("da la vuelta después de Z-99", () => {
    expect(nextCode("Z-99")).toBe("A-00");
  });
  it("salta códigos que siguen en uso", () => {
    const busy = new Set(["A-01", "A-02"]);
    expect(nextAvailableCode("A-00", (c) => busy.has(c))).toBe("A-03");
  });
  it("falla si los 2.600 están ocupados", () => {
    expect(() => nextAvailableCode(null, () => true)).toThrow();
  });
  it("normaliza lo que escribe Daniel", () => {
    expect(normalizeCode("a5")).toBe("A-05");
    expect(normalizeCode(" b 12 ")).toBe("B-12");
    expect(normalizeCode("c-07")).toBe("C-07");
    expect(normalizeCode("hola")).toBeNull();
  });
});

describe("celular colombiano", () => {
  it("normaliza formatos comunes", () => {
    expect(normalizeColombianMobile("300 123 4567")).toBe("+573001234567");
    expect(normalizeColombianMobile("+57 300-123-4567")).toBe("+573001234567");
    expect(normalizeColombianMobile("573001234567")).toBe("+573001234567");
  });
  it("rechaza números inválidos", () => {
    expect(normalizeColombianMobile("123")).toBeNull();
    expect(normalizeColombianMobile("6011234567")).toBeNull(); // fijo
  });
});

describe("máquina de estados", () => {
  it("aprobar la cotización pasa directo a reparación", () => {
    expect(canTransition("QUOTE_SENT", "IN_REPAIR")).toBe(true);
  });
  it("permite negociar y recotizar", () => {
    expect(canTransition("QUOTE_SENT", "IN_REPAIR")).toBe(true);
    expect(canTransition("QUOTE_SENT", "RETURN_READY")).toBe(true);
  });
  it("no se puede entregar un equipo que no está listo", () => {
    expect(canTransition("RECEIVED", "DELIVERED")).toBe(false);
    expect(canTransition("IN_REPAIR", "DELIVERED")).toBe(false);
  });
  it("entregado es final", () => {
    expect(canTransition("DELIVERED", "READY")).toBe(false);
  });
  it("READY y RETURN_READY esperan retiro", () => {
    expect(isAwaitingPickup("READY")).toBe(true);
    expect(isAwaitingPickup("RETURN_READY")).toBe(true);
    expect(isAwaitingPickup("IN_REPAIR")).toBe(false);
  });
});

describe("horario de atención", () => {
  it("lunes 10:00 está dentro", () => {
    expect(isWithinBusinessHours(co("2026-12-07T10:00:00"))).toBe(true);
  });
  it("antes de las 9:30 y desde las 18:00 está fuera", () => {
    expect(isWithinBusinessHours(co("2026-12-07T09:29:00"))).toBe(false);
    expect(isWithinBusinessHours(co("2026-12-07T18:00:00"))).toBe(false);
  });
  it("lunes 8:00 se pospone a las 9:30 del mismo día", () => {
    expect(nextBusinessWindow(co("2026-12-07T08:00:00")).toISOString()).toBe(
      co("2026-12-07T09:30:00").toISOString(),
    );
  });
  it("viernes 19:00 se pospone al lunes 9:30", () => {
    expect(nextBusinessWindow(co("2026-12-04T19:00:00")).toISOString()).toBe(
      co("2026-12-07T09:30:00").toISOString(),
    );
  });
  it("sábado se pospone al lunes 9:30", () => {
    expect(nextBusinessWindow(co("2026-12-05T11:00:00")).toISOString()).toBe(
      co("2026-12-07T09:30:00").toISOString(),
    );
  });
});

describe("recordatorios", () => {
  it("cotización: 5 recordatorios diarios, todos en horario de atención", () => {
    const times = quoteReminderTimes(co("2026-12-07T11:00:00"));
    expect(times).toHaveLength(5);
    for (const t of times) expect(isWithinBusinessHours(t)).toBe(true);
  });
  it("reciclaje automático exactamente 24 h después del aviso final", () => {
    const all = pickupReminders(co("2026-12-07T11:00:00"));
    const [final, recycle] = all.slice(-2);
    expect(recycle!.kind).toBe("AUTO_RECYCLE");
    expect(recycle!.at.getTime() - final!.at.getTime()).toBe(86_400_000);
  });
  it("retiro: un aviso diario la primera semana y el final a los 60 días", () => {
    const finished = co("2026-12-07T11:00:00"); // lunes
    const all = pickupReminders(finished);
    const daily = all.filter((r) => r.kind === "PICKUP_DAILY");
    const final = all.find((r) => r.kind === "PICKUP_FINAL_60D")!;
    expect(all.map((r) => r.kind)).toEqual([...daily.map(() => "PICKUP_DAILY"), "PICKUP_FINAL_60D", "AUTO_RECYCLE"]);
    expect(daily).toHaveLength(7);
    expect(daily[0]!.at.getTime()).toBeGreaterThanOrEqual(finished.getTime() + 86_400_000);
    expect(final.at.getTime()).toBeGreaterThanOrEqual(finished.getTime() + 60 * 86_400_000);
    for (const r of all.filter((x) => x.kind !== "AUTO_RECYCLE")) expect(isWithinBusinessHours(r.at)).toBe(true); // el reciclaje no manda nada
    // Ningún día se repite y ninguno cae en fin de semana.
    const days = daily.map((r) => r.at.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }));
    expect(new Set(days).size).toBe(7);
    for (const r of daily) expect([0, 6]).not.toContain(new Date(r.at.getTime() - 5 * 3_600_000).getUTCDay());
    // Listo un lunes: martes a viernes, y luego lunes, martes y miércoles siguientes.
    expect(days).toEqual(["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15", "2026-12-16"]);
  });
});

describe("normalizePhone (celulares de cualquier país)", () => {
  it.each([
    ["300 123 4567", "+573001234567"], // sin código: Colombia, como siempre
    ["573001234567", "+573001234567"],
    ["+57 300 123 4567", "+573001234567"],
    ["0057 300 123 4567", "+573001234567"],
    ["+34 600 123 456", "+34600123456"],
    ["0034600123456", "+34600123456"],
    ["+1 (305) 555-0123", "+13055550123"],
    ["+58 414-1234567", "+584141234567"],
    ["+593 99 123 4567", "+593991234567"],
    ["  +34600123456  ", "+34600123456"],
  ])("%s → %s", (raw, expected) => expect(normalizePhone(raw)).toBe(expected));

  it.each([
    "", "abc", "12345", "600123456", // sin «+»: solo vale un celular colombiano
    "+57 601 234 5678", // +57 debe ser celular colombiano
    "+34", "+0 600 123 456", "+1234567", // muy corto / empieza en 0
    "+1234567890123456", // más de 15 dígitos
  ])("rechaza «%s»", (raw) => expect(normalizePhone(raw)).toBeNull());

  it("sin «+» solo se acepta el código del país si viene de WhatsApp (bare)", () => {
    expect(normalizePhone("34600123456")).toBeNull();
    expect(normalizePhone("34600123456", { bare: true })).toBe("+34600123456");
    expect(normalizePhone("573001234567", { bare: true })).toBe("+573001234567");
    expect(normalizePhone("123", { bare: true })).toBeNull();
  });
});
