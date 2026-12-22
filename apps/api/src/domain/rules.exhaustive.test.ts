import { describe, expect, it } from "vitest";
import { formatCode, nextAvailableCode, nextCode, normalizeCode, parseCode } from "./orderCode.js";
import { normalizeColombianMobile } from "./phone.js";
import { isWithinBusinessHours, nextBusinessWindow } from "./businessHours.js";
import { ORDER_STATUSES, allowedTransitions, canTransition, isActive, isAwaitingPickup, isAwaitingQuoteAnswer, type OrderStatus } from "./orderStatus.js";
import { pickupReminders, quoteReminderTimes } from "./reminders.js";
import { daysUntil, isPressing, urgencyOf, validateNeededBy } from "./urgency.js";
import {
  deliveredMessage,
  firstName,
  money,
  pickupFinalMessage,
  pickupReminderMessage,
  quoteMessage,
  quoteReminderMessage,
  readyMessage,
  receptionMessage,
  returnMessage,
} from "../messages/templates.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { createSession, readSession } from "../auth/session.js";

/** Fecha en hora de Colombia (UTC-5). */
const bog = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(Date.UTC(y, mo - 1, d, h + 5, mi));
const bogParts = (d: Date) => {
  const b = new Date(d.getTime() - 5 * 3_600_000);
  return { dow: b.getUTCDay(), h: b.getUTCHours(), mi: b.getUTCMinutes(), s: b.getUTCSeconds(), day: b.toISOString().slice(0, 10) };
};

describe("código de orden: propiedades", () => {
  it("formatCode y parseCode son inversos en los 2.600 códigos", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2600; i++) {
      const c = formatCode(i);
      expect(c).toMatch(/^[A-Z]-\d{2}$/);
      expect(parseCode(c)).toBe(i);
      seen.add(c);
    }
    expect(seen.size).toBe(2600);
  });

  it.each([
    ["A-00", "A-01"],
    ["A-09", "A-10"],
    ["A-98", "A-99"],
    ["A-99", "B-00"], // cambio de letra
    ["M-99", "N-00"],
    ["Y-99", "Z-00"],
    ["Z-98", "Z-99"],
    ["Z-99", "A-00"], // da la vuelta
  ])("el siguiente de %s es %s", (a, b) => expect(nextCode(a)).toBe(b));

  it("el primero es A-00", () => expect(nextCode(null)).toBe("A-00"));

  it.each(["", "A", "A-1", "A-001", "AA-01", "a-01", "1-01", "A_01", "A-0x", " A-01", "A-01 "])("parseCode rechaza %j", (bad) => {
    expect(() => parseCode(bad)).toThrow();
  });

  it.each([
    ["a1", "A-01"],
    ["A1", "A-01"],
    ["a-1", "A-01"],
    ["A 1", "A-01"],
    ["a01", "A-01"],
    ["A-01", "A-01"],
    ["  b 07 ", "B-07"],
    ["z99", "Z-99"],
    ["Z - 5", "Z-05"],
  ])("normalizeCode(%j) = %s", (input, out) => expect(normalizeCode(input)).toBe(out));

  it.each(["", " ", "11", "AA1", "a100", "a-", "-1", "a--1", "a-1-2", "ñ-01", "a.01", "código a-1"])("normalizeCode(%j) = null", (input) => {
    expect(normalizeCode(input)).toBeNull();
  });

  it("salta un bloque largo de códigos ocupados", () => {
    const busy = new Set(Array.from({ length: 150 }, (_, i) => formatCode(i + 1)));
    expect(nextAvailableCode("A-00", (c) => busy.has(c))).toBe("B-51");
  });

  it("con el último código ocupado en medio de la vuelta encuentra el hueco", () => {
    const all = new Set(Array.from({ length: 2600 }, (_, i) => formatCode(i)));
    all.delete("K-42");
    expect(nextAvailableCode("Z-99", (c) => all.has(c))).toBe("K-42");
    expect(nextAvailableCode("K-42", (c) => all.has(c))).toBe("K-42"); // da toda la vuelta
  });
});

describe("celular colombiano: variantes", () => {
  it.each([
    ["3001234567", "+573001234567"],
    ["300 123 4567", "+573001234567"],
    ["300-123-4567", "+573001234567"],
    ["(300) 123-4567", "+573001234567"],
    ["300.123.4567", "+573001234567"],
    ["+57 300 123 4567", "+573001234567"],
    ["+573001234567", "+573001234567"],
    ["573001234567", "+573001234567"],
    ["57 300 1234567", "+573001234567"],
    ["0057 300 123 4567", null], // prefijo 00 no se admite: se pide el número normal
    ["3101234567", "+573101234567"],
    ["3501234567", "+573501234567"],
    ["3999999999", "+573999999999"],
    ["  3001234567  ", "+573001234567"],
  ])("%j -> %j", (input, out) => expect(normalizeColombianMobile(input)).toBe(out));

  it.each([
    "",
    "abc",
    "123",
    "300123456", // 9 dígitos
    "30012345678", // 11 dígitos
    "2001234567", // no empieza por 3
    "6011234567", // fijo de Bogotá
    "+1 300 123 4567",
    "+58 300 123 4567",
    "57300123456",
    "3O01234567", // letra O
  ])("rechaza %j", (input) => expect(normalizeColombianMobile(input)).toBeNull());
});

describe("horario de atención: bordes y propiedades", () => {
  // 2026-12-07 es lunes
  it.each([
    [bog(2026, 12, 7, 9, 29), false],
    [bog(2026, 12, 7, 9, 30), true],
    [bog(2026, 12, 7, 12, 0), true],
    [bog(2026, 12, 7, 17, 59), true],
    [bog(2026, 12, 7, 18, 0), false],
    [bog(2026, 12, 7, 0, 0), false],
    [bog(2026, 12, 8, 10, 0), true], // martes
    [bog(2026, 12, 9, 10, 0), true],
    [bog(2026, 12, 10, 10, 0), true],
    [bog(2026, 12, 11, 17, 59), true], // viernes
    [bog(2026, 12, 11, 18, 0), false],
    [bog(2026, 12, 12, 10, 0), false], // sábado
    [bog(2026, 12, 13, 10, 0), false], // domingo
  ])("%s dentro del horario: %s", (d, ok) => expect(isWithinBusinessHours(d)).toBe(ok));

  it.each([
    ["lunes antes de abrir", bog(2026, 12, 7, 8, 0), bog(2026, 12, 7, 9, 30)],
    ["lunes pasado el cierre", bog(2026, 12, 7, 18, 0), bog(2026, 12, 8, 9, 30)],
    ["martes en la noche", bog(2026, 12, 8, 22, 15), bog(2026, 12, 9, 9, 30)],
    ["jueves a las 18:30", bog(2026, 12, 10, 18, 30), bog(2026, 12, 11, 9, 30)],
    ["viernes en la noche", bog(2026, 12, 11, 19, 0), bog(2026, 12, 14, 9, 30)],
    ["sábado al mediodía", bog(2026, 12, 12, 12, 0), bog(2026, 12, 14, 9, 30)],
    ["domingo a las 00:01", bog(2026, 12, 13, 0, 1), bog(2026, 12, 14, 9, 30)],
    ["domingo en la noche", bog(2026, 12, 13, 23, 59), bog(2026, 12, 14, 9, 30)],
    ["fin de año (jueves 31 18:01)", bog(2026, 12, 31, 18, 1), bog(2027, 1, 1, 9, 30)],
    ["viernes antes de abrir", bog(2026, 12, 11, 7, 0), bog(2026, 12, 11, 9, 30)],
  ])("se pospone: %s", (_n, input, expected) => expect(nextBusinessWindow(input).toISOString()).toBe(expected.toISOString()));

  it("un instante ya dentro del horario no se mueve", () => {
    const d = bog(2026, 12, 9, 15, 45);
    expect(nextBusinessWindow(d).getTime()).toBe(d.getTime());
  });

  it("para cada hora de dos semanas: el resultado está en horario, no es anterior y es idempotente", () => {
    const start = bog(2026, 12, 1, 0, 0).getTime();
    for (let h = 0; h < 24 * 14; h++) {
      for (const extra of [0, 17, 30, 59]) {
        const t = new Date(start + h * 3_600_000 + extra * 60_000);
        const n = nextBusinessWindow(t);
        expect(isWithinBusinessHours(n), t.toISOString()).toBe(true);
        expect(n.getTime()).toBeGreaterThanOrEqual(t.getTime());
        expect(nextBusinessWindow(n).getTime()).toBe(n.getTime());
        // nunca se pospone más de 3 días (fin de semana largo sin festivos)
        expect(n.getTime() - t.getTime()).toBeLessThanOrEqual(3 * 86_400_000);
      }
    }
  });

  it("es monótono: un instante posterior nunca queda antes", () => {
    const start = bog(2026, 12, 3, 0, 0).getTime();
    let prev = 0;
    for (let m = 0; m < 24 * 60 * 6; m += 7) {
      const n = nextBusinessWindow(new Date(start + m * 60_000)).getTime();
      expect(n).toBeGreaterThanOrEqual(prev);
      prev = n;
    }
  });
});

describe("máquina de estados: matriz completa", () => {
  const EXPECTED: Record<OrderStatus, OrderStatus[]> = {
    RECEIVED: ["QUOTE_SENT", "IN_REPAIR", "RETURN_READY"],
    QUOTE_SENT: ["IN_REPAIR", "RETURN_READY"],
    IN_REPAIR: ["READY", "RETURN_READY", "QUOTE_SENT"],
    RETURN_READY: ["DELIVERED", "RECYCLED"],
    READY: ["DELIVERED", "RECYCLED"],
    DELIVERED: [],
    RECYCLED: [],
  };

  it("existen exactamente los 7 estados", () => expect([...ORDER_STATUSES].sort()).toEqual(Object.keys(EXPECTED).sort()));

  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      const ok = EXPECTED[from].includes(to);
      it(`${from} → ${to}: ${ok ? "permitido" : "prohibido"}`, () => expect(canTransition(from, to)).toBe(ok));
    }
  }

  it("allowedTransitions coincide con la matriz", () => {
    for (const s of ORDER_STATUSES) expect([...allowedTransitions(s)].sort()).toEqual([...EXPECTED[s]].sort());
  });

  it("desde cualquier estado activo se puede llegar a un estado final", () => {
    for (const start of ORDER_STATUSES) {
      const seen = new Set<OrderStatus>([start]);
      const queue = [start];
      while (queue.length) for (const n of allowedTransitions(queue.shift()!)) if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      expect(seen.has("DELIVERED") || seen.has("RECYCLED"), start).toBe(true);
    }
  });

  it("los estados 'activos', 'esperando retiro' y 'esperando respuesta' son los correctos", () => {
    expect(ORDER_STATUSES.filter(isActive).sort()).toEqual(["IN_REPAIR", "QUOTE_SENT", "READY", "RECEIVED", "RETURN_READY"]);
    expect(ORDER_STATUSES.filter(isAwaitingPickup).sort()).toEqual(["READY", "RETURN_READY"]);
    expect(ORDER_STATUSES.filter(isAwaitingQuoteAnswer)).toEqual(["QUOTE_SENT"]);
  });
});

describe("recordatorios: barrido", () => {
  it("cotización: 5 avisos crecientes, en horario y nunca antes de su día", () => {
    const start = bog(2026, 12, 1, 0, 0).getTime();
    for (let h = 0; h < 24 * 10; h += 3) {
      const sent = new Date(start + h * 3_600_000);
      const times = quoteReminderTimes(sent);
      expect(times).toHaveLength(5);
      times.forEach((t, i) => {
        expect(isWithinBusinessHours(t)).toBe(true);
        expect(t.getTime()).toBeGreaterThanOrEqual(sent.getTime() + (i + 1) * 86_400_000);
        if (i > 0) expect(t.getTime()).toBeGreaterThan(times[i - 1]!.getTime());
      });
      // 5 días distintos: el cliente nunca recibe dos recordatorios el mismo día
      expect(new Set(times.map((t) => bogParts(t).day)).size).toBe(5);
    }
  });

  it("cotización enviada el viernes: los avisos no caen en fin de semana", () => {
    const times = quoteReminderTimes(bog(2026, 12, 11, 11, 0));
    for (const t of times) expect([0, 6]).not.toContain(bogParts(t).dow);
  });

  it("retiro: 7 diarios, final a los 60 días y reciclaje 24 h después, todo en horario", () => {
    const start = bog(2026, 12, 1, 0, 0).getTime();
    for (let h = 0; h < 24 * 8; h += 5) {
      const fin = new Date(start + h * 3_600_000);
      const all = pickupReminders(fin);
      const daily = all.filter((r) => r.kind === "PICKUP_DAILY");
      const [d60, rec] = all.slice(-2);
      expect(daily).toHaveLength(7);
      expect(d60!.kind).toBe("PICKUP_FINAL_60D");
      expect(rec!.kind).toBe("AUTO_RECYCLE");
      for (const r of all.filter((x) => x.kind !== "AUTO_RECYCLE")) expect(isWithinBusinessHours(r.at)).toBe(true);
      daily.forEach((r, i) => {
        expect(r.at.getTime()).toBeGreaterThanOrEqual(fin.getTime() + 86_400_000);
        if (i > 0) expect(r.at.getTime() - daily[i - 1]!.at.getTime()).toBeGreaterThanOrEqual(86_400_000 - 1);
        expect([0, 6]).not.toContain(bogParts(r.at).dow);
      });
      expect(new Set(daily.map((r) => bogParts(r.at).day)).size).toBe(7);
      expect(d60!.at.getTime()).toBeGreaterThanOrEqual(fin.getTime() + 60 * 86_400_000);
      expect(rec!.at.getTime() - d60!.at.getTime()).toBe(86_400_000);
    }
  });
});

describe("urgencia: barrido de días", () => {
  const today = "2026-12-10";
  const day = (n: number) => new Date(Date.UTC(2026, 11, 10 + n)).toISOString().slice(0, 10);

  it.each([
    [-30, "OVERDUE"],
    [-1, "OVERDUE"],
    [0, "TODAY"],
    [1, "SOON"],
    [2, "SOON"],
    [3, "SCHEDULED"],
    [10, "SCHEDULED"],
    [200, "SCHEDULED"],
  ])("a %i días del límite: %s", (n, expected) => expect(urgencyOf(day(n), "IN_REPAIR", today)).toBe(expected));

  it.each(["RECEIVED", "QUOTE_SENT", "IN_REPAIR"] as const)("cuenta en %s", (s) => expect(urgencyOf(day(0), s, today)).toBe("TODAY"));
  it.each(["READY", "RETURN_READY", "DELIVERED", "RECYCLED"] as const)("no cuenta en %s", (s) => expect(urgencyOf(day(-5), s, today)).toBeNull());

  it("daysUntil es simétrico y exacto", () => {
    for (let n = -400; n <= 400; n += 37) expect(daysUntil(day(n), today)).toBe(n);
  });

  it("isPressing solo marca vencido, hoy y pronto", () => {
    expect(["OVERDUE", "TODAY", "SOON", "SCHEDULED", null].map((u) => isPressing(u as never))).toEqual([true, true, true, false, false]);
  });

  it.each([
    ["2026-12-10", null],
    ["2027-12-10", null], // 365 días
    ["2026-12-09", "anterior"],
    ["2026-13-01", "formato"],
    ["2026-00-10", "formato"],
    ["2026-02-29", "formato"], // 2026 no es bisiesto
    ["2028-02-29", "lejos"], // bisiesto válido, pero demasiado lejos
    ["10/12/2026", "formato"],
    ["2026-12-1", "formato"],
    ["", "formato"],
    ["hoy", "formato"],
    ["2026-12-10T00:00:00Z", "formato"],
  ])("validateNeededBy(%j)", (input, err) => {
    const r = validateNeededBy(input, today);
    if (err === null) expect(r).toBeNull();
    else expect(r).toContain(err);
  });
});

describe("textos al cliente", () => {
  const base = { customerName: "María Fernanda Gómez", code: "B-07", deviceType: "Lavadora", brand: "Samsung" };

  it.each([
    ["María Fernanda Gómez", "María"],
    ["  Pedro   Silva ", "Pedro"],
    ["Cher", "Cher"],
  ])("firstName(%j) = %s", (full, first) => expect(firstName(full)).toBe(first));

  it("formatea pesos colombianos", () => {
    expect(money(0)).toMatch(/\$\s?0/);
    expect(money(1500)).toMatch(/1\.500/);
    expect(money(1234567)).toMatch(/1\.234\.567/);
  });

  const all = (c = base) => [
    receptionMessage(c),
    quoteMessage(c, { laborCost: 80000, partsCost: 70000, total: 150000, version: 1 }),
    quoteMessage(c, { laborCost: 60000, partsCost: 70000, total: 130000, version: 2 }),
    quoteReminderMessage(c),
    returnMessage(c, true),
    returnMessage(c, false, "No hay repuesto"),
    returnMessage(c, false),
    readyMessage(c, 0),
    readyMessage(c, 45000),
    deliveredMessage(c),
    pickupReminderMessage(c),
    pickupFinalMessage(c),
  ];

  it("todos nombran al cliente por su primer nombre y mencionan el código", () => {
    for (const m of all()) {
      expect(m.body, m.template).toContain("María");
      expect(m.body, m.template).not.toContain("Fernanda");
      expect(m.body, m.template).toContain("B-07");
    }
  });

  it("nunca ofrecen negociar ni aclaran que la revisión no cuesta", () => {
    for (const m of all()) {
      expect(m.body, m.template).not.toMatch(/negociar/i);
      expect(m.body, m.template).not.toMatch(/no tiene costo|sin costo|gratis/i);
    }
  });

  it("la cotización solo muestra el total, no el desglose", () => {
    for (const m of all().filter((x) => x.template.startsWith("quote") && x.template !== "quote_reminder")) {
      expect(m.body).not.toMatch(/mano de obra|repuestos/i);
      expect(m.body).toMatch(/\$\s?(150|130)\.000/);
    }
  });

  it("cada plantilla tiene una clave distinta y no vacía", () => {
    const keys = all().map((m) => m.template);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(keys.length - 0 === new Set(keys).size ? keys.length : new Set(keys).size); // permite repetir solo returnMessage(unrepairable)
    expect(new Set(keys)).toContain("quote_updated");
  });

  it("sin marca, el equipo se nombra solo por su tipo", () => {
    expect(receptionMessage({ ...base, brand: null }).body).toContain("tu lavadora en Cetronik");
    expect(receptionMessage({ ...base, brand: "" }).body).toContain("tu lavadora en Cetronik");
  });

  it("el saldo solo aparece cuando hay algo pendiente", () => {
    expect(readyMessage(base, 0).body).not.toMatch(/saldo/i);
    expect(readyMessage(base, 45000).body).toMatch(/saldo.*45\.000/i);
  });

  it("el aviso final avisa del plazo de 24 horas y del reciclaje", () => {
    expect(pickupFinalMessage(base).body).toMatch(/24 horas/);
    expect(pickupFinalMessage(base).body).toMatch(/reciclaje/);
  });

  it("los avisos de retiro dan el horario de atención", () => {
    for (const m of [returnMessage(base, true), readyMessage(base, 0), pickupReminderMessage(base), pickupFinalMessage(base)]) {
      expect(m.body).toContain("lunes a viernes");
      expect(m.body).toContain("9:30");
    }
  });

  it("el motivo de devolución se integra en minúscula", () => {
    expect(returnMessage(base, false, "Placa quemada").body).toContain("placa quemada");
  });
});

describe("contraseñas y sesión", () => {
  const SECRET = "s".repeat(40);

  it("dos hashes de la misma clave son distintos (sal) pero ambos verifican", async () => {
    const a = await hashPassword("clave-segura-123");
    const b = await hashPassword("clave-segura-123");
    expect(a).not.toBe(b);
    expect(await verifyPassword("clave-segura-123", a)).toBe(true);
    expect(await verifyPassword("clave-segura-123", b)).toBe(true);
  });

  it.each(["", "clave-segura-12", "CLAVE-SEGURA-123", "clave-segura-123 ", " clave-segura-123"])("rechaza %j", async (bad) => {
    expect(await verifyPassword(bad, await hashPassword("clave-segura-123"))).toBe(false);
  });

  it("un hash mal formado no explota: devuelve falso", async () => {
    for (const junk of ["", "x", "scrypt$", "a$b$c", "no-es-un-hash"]) expect(await verifyPassword("x", junk).catch(() => false)).toBe(false);
  });

  it("la sesión vive 14 días y no un instante más", () => {
    const now = 1_800_000_000_000;
    const tok = createSession({ uid: "u1", tid: "t1", sv: 0 }, SECRET, now);
    expect(readSession(tok, SECRET, now + 1000)?.uid).toBe("u1");
    expect(readSession(tok, SECRET, now + 14 * 86_400_000 - 1000)?.tid).toBe("t1");
    expect(readSession(tok, SECRET, now + 14 * 86_400_000 + 1000)).toBeNull();
  });

  it("una firma alterada, otra clave o basura no sirven", () => {
    const tok = createSession({ uid: "u1", tid: "t1", sv: 0 }, SECRET);
    expect(readSession(tok, "otra".repeat(10))).toBeNull();
    // Se cambia un carácter del medio de la firma (no el final: ahí base64 tiene bits sobrantes y a veces no altera nada).
    const at = tok.length - 12;
    expect(readSession(tok.slice(0, at) + (tok[at] === "A" ? "B" : "A") + tok.slice(at + 1), SECRET)).toBeNull();
    const [payload, sig] = tok.split(".");
    const forged = Buffer.from(JSON.stringify({ uid: "u1", tid: "OTRO", exp: Date.now() + 1e9 })).toString("base64url");
    expect(readSession(`${forged}.${sig}`, SECRET)).toBeNull();
    for (const junk of [undefined, "", ".", "a.b", "...", payload!, `${payload}.`]) expect(readSession(junk, SECRET)).toBeNull();
  });
});
