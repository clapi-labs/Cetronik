import { describe, expect, it } from "vitest";
import { isPressing, urgencyOf, validateNeededBy } from "./urgency.js";

const TODAY = "2026-12-02";

describe("urgencia", () => {
  it("clasifica por días que faltan", () => {
    expect(urgencyOf("2026-12-01", "IN_REPAIR", TODAY)).toBe("OVERDUE");
    expect(urgencyOf("2026-12-02", "RECEIVED", TODAY)).toBe("TODAY");
    expect(urgencyOf("2026-12-03", "QUOTE_SENT", TODAY)).toBe("SOON");
    expect(urgencyOf("2026-12-04", "QUOTE_SENT", TODAY)).toBe("SOON");
    expect(urgencyOf("2026-12-05", "RECEIVED", TODAY)).toBe("SCHEDULED");
  });

  it("cruza fin de mes y de año", () => {
    expect(urgencyOf("2027-01-01", "RECEIVED", "2026-12-31")).toBe("SOON");
    expect(urgencyOf("2026-12-31", "RECEIVED", "2027-01-01")).toBe("OVERDUE");
  });

  it("sin fecha, o con el equipo ya listo o cerrado, no hay urgencia", () => {
    expect(urgencyOf(null, "RECEIVED", TODAY)).toBeNull();
    for (const s of ["READY", "RETURN_READY", "DELIVERED", "RECYCLED"] as const) {
      expect(urgencyOf("2026-12-02", s, TODAY)).toBeNull();
    }
  });

  it("solo apremia lo vencido, de hoy o de uno o dos días", () => {
    expect(["OVERDUE", "TODAY", "SOON"].map((u) => isPressing(u as never))).toEqual([true, true, true]);
    expect(isPressing("SCHEDULED")).toBe(false);
    expect(isPressing(null)).toBe(false);
  });

  it("valida la fecha límite", () => {
    expect(validateNeededBy("2026-12-02", TODAY)).toBeNull(); // hoy es válido: "para hoy mismo"
    expect(validateNeededBy("2026-12-20", TODAY)).toBeNull();
    expect(validateNeededBy("2026-12-01", TODAY)).toMatch(/anterior a hoy/);
    expect(validateNeededBy("2026-02-31", TODAY)).toMatch(/formato/);
    expect(validateNeededBy("mañana", TODAY)).toMatch(/formato/);
    expect(validateNeededBy("2028-12-02", TODAY)).toMatch(/lejos/);
  });
});
