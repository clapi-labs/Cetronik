import { describe, expect, it } from "vitest";
import { nextAvailableCode, nextCode, normalizeCode } from "./orderCode.js";
import { normalizeColombianMobile } from "./phone.js";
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
    expect(canTransition("QUOTE_SENT", "NEGOTIATING")).toBe(true);
    expect(canTransition("NEGOTIATING", "QUOTE_SENT")).toBe(true);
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
    const [, final, recycle] = pickupReminders(co("2026-12-07T11:00:00"));
    expect(recycle!.kind).toBe("AUTO_RECYCLE");
    expect(recycle!.at.getTime() - final!.at.getTime()).toBe(86_400_000);
  });
  it("retiro: aviso a los 30 días y final a los 60", () => {
    const finished = co("2026-12-07T11:00:00");
    const [first, final] = pickupReminders(finished);
    expect(first!.kind).toBe("PICKUP_30D");
    expect(final!.kind).toBe("PICKUP_FINAL_60D");
    expect(first!.at.getTime()).toBeGreaterThanOrEqual(finished.getTime() + 30 * 86_400_000);
    expect(final!.at.getTime()).toBeGreaterThanOrEqual(finished.getTime() + 60 * 86_400_000);
    expect(isWithinBusinessHours(first!.at)).toBe(true);
    expect(isWithinBusinessHours(final!.at)).toBe(true);
  });
});
