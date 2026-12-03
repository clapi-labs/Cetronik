import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { bogotaDay } from "../services/dashboard.js";
import { createOrder } from "../services/orders.js";
import { handleTelegramUpdate } from "./engine.js";
import type { TelegramApi } from "./telegram.js";

/**
 * 100 escenarios de punta a punta del bot: lo que Daniel escribe → lo que el bot responde → lo que queda en la base.
 * Es la prueba de regresión del flujo completo: se corre con `npm test` y debe seguir en 100/100.
 * Requiere la base local con migraciones. Cada escenario usa su propio negocio y su propio chat.
 */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let updateId = 5_000_000;
let chatSeq = 0;
let offsetMs = 0;

type Stage = "RECEIVED" | "QUOTE_SENT" | "IN_REPAIR" | "READY" | "RETURN_READY" | "DELIVERED";
type Setup = Stage | { stage: Stage; deposit?: { amount: number; paid: boolean }; neededBy?: string };
/** [mensaje, ...lo que debe decir la respuesta]. Un «!» al inicio = no debe decirlo. */
type Step = [string, ...string[]];

interface Ctx {
  tenantId: string;
  chatId: string;
  sent: string[];
  say: (t: string) => Promise<void>;
  order: (code: string) => ReturnType<typeof prisma.order.findFirstOrThrow>;
  orders: () => Promise<{ code: string; status: string; neededBy: Date | null; depositAmount: number | null; depositPaid: boolean; returnReason: string | null; customer: { fullName: string; phone: string } }[]>;
  pending: () => Promise<number>;
  today: string;
}
interface Scenario {
  name: string;
  orders?: Setup[];
  steps: Step[];
  status?: Record<string, string>;
  pending?: number;
  check?: (c: Ctx) => Promise<void>;
  failSend?: boolean;
}

const squash = (s: string) => s.replace(/\s/g, "").toLowerCase();
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function newCtx(failSend = false): Promise<Ctx> {
  const tenantId = (await prisma.tenant.create({ data: { name: `esc-${suffix}-${++chatSeq}` } })).id;
  const chatId = String(8_000_000_000 + chatSeq);
  const sent: string[] = [];
  const api: TelegramApi = {
    downloadFile: () => Promise.reject(new Error("sin fotos en esta prueba")),
    send: (_c, text) => {
      if (failSend) return Promise.reject(new Error("Telegram caído"));
      sent.push(text);
      return Promise.resolve();
    },
  };
  const deps = { prisma, api, now: () => new Date(Date.now() + offsetMs), log: () => undefined };
  return {
    tenantId,
    chatId,
    sent,
    today: bogotaDay(new Date()),
    say: (text) => handleTelegramUpdate(deps, { updateId: updateId++, chatId, text, callbackData: null }, { tenantId }),
    order: (code) => prisma.order.findFirstOrThrow({ where: { tenantId, code }, orderBy: { receivedAt: "desc" } }),
    orders: () => prisma.order.findMany({ where: { tenantId }, orderBy: { receivedAt: "asc" }, include: { customer: true } }),
    pending: () => prisma.botPending.count({ where: { tenantId, chatId } }),
  };
}

/** Lleva un equipo a una etapa usando el propio bot (así también se prueba el camino feliz). */
async function setup(c: Ctx, list: Setup[]) {
  for (const [i, s] of list.entries()) {
    const spec = typeof s === "string" ? { stage: s } : s;
    const code = `A-${String(i).padStart(2, "0")}`;
    await createOrder(prisma, {
      tenantId: c.tenantId,
      customer: { fullName: `Cliente Prueba${"abcdefghijkl"[i]} Apellido`, phone: `300200${String(1000 + i)}` },
      device: { type: "Lavadora", brand: "LG", fault: "No enciende" },
      deposit: spec.deposit,
      neededBy: spec.neededBy ?? null,
    });
    const path: Record<Stage, string[]> = {
      RECEIVED: [],
      QUOTE_SENT: [`${code} cotización 100000`],
      IN_REPAIR: [`${code} cotización 100000`, `${code} aprobó`],
      READY: [`${code} cotización 100000`, `${code} aprobó`, `${code} listo`],
      RETURN_READY: [`${code} devolver sin reparar, no hay repuesto`],
      DELIVERED: [`${code} cotización 100000`, `${code} aprobó`, `${code} listo`, `${code} entregado`],
    };
    for (const msg of path[spec.stage]) {
      await c.say(msg);
      await c.say("sí");
    }
  }
  c.sent.length = 0;
}

const TPL = (o: Record<string, string> = {}) =>
  Object.entries({
    Nombre: "Laura Gómez",
    Celular: "3001234567",
    Equipo: "Nevera",
    Marca: "Samsung",
    Modelo: "RT38",
    Falla: "No enfría",
    Accesorios: "",
    "Lo trae": "",
    Abono: "",
    "Para cuándo": "",
    "Autorizó datos": "Sí",
    ...o,
  })
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");

const S: Scenario[] = [
  // ───────────── Cotizar (1-17)
  { name: "cotización simple con código en mayúscula", orders: ["RECEIVED"], steps: [["A-00 cotización 190000", "$190.000", "Responde SÍ"], ["sí", "cotización v1"]], status: { "A-00": "QUOTE_SENT" } },
  { name: "código sin guion y minúscula (a0)", orders: ["RECEIVED"], steps: [["a0 cotizacion 190.000", "A-00", "$190.000"]], pending: 1 },
  { name: "código pegado (A00) y «mil»", orders: ["RECEIVED"], steps: [["A00 el precio es 150 mil", "$150.000"]], pending: 1 },
  {
    name: "mano de obra + repuestos se guardan por separado",
    orders: ["RECEIVED"],
    steps: [["A-00 cotización mano de obra 120 mil repuestos 70 mil", "$190.000", "mano de obra $120.000", "repuestos $70.000"], ["sí", "✅"]],
    check: async (c) => {
      const q = await prisma.quote.findFirstOrThrow({ where: { order: { tenantId: c.tenantId } } });
      expect([q.laborCost, q.partsCost, q.total]).toEqual([120000, 70000, 190000]);
    },
  },
  { name: "«1,5 millones»", orders: ["RECEIVED"], steps: [["A-00 cotización 1,5 millones", "$1.500.000"]], pending: 1 },
  { name: "«$85.000 pesos» con frase larga", orders: ["RECEIVED"], steps: [["para el equipo A-00 la cotización es de $85.000 pesos", "$85.000"]], pending: 1 },
  { name: "«90k»", orders: ["RECEIVED"], steps: [["A-00 cotización 90k", "$90.000"]], pending: 1 },
  { name: "repuestos «sin»: solo mano de obra", orders: ["RECEIVED"], steps: [["A-00 cotización mano de obra 100000 repuestos sin", "$100.000"]], pending: 1 },
  { name: "cotización sin monto pregunta cuánto", orders: ["RECEIVED"], steps: [["A-00 cotización", "¿De cuánto es la cotización"]], pending: 0 },
  { name: "dos montos sueltos pide el total", orders: ["RECEIVED"], steps: [["A-00 cotización 100000 y 200000", "varios montos"]], pending: 0 },
  { name: "mano de obra con texto en vez de monto", orders: ["RECEIVED"], steps: [["A-00 cotización mano de obra abc", "No entendí el monto"]], pending: 0 },
  { name: "equipo inexistente", steps: [["A-77 cotización 100000", "No encuentro el equipo A-77"]], pending: 0 },
  { name: "recotizar reemplaza la anterior (v2)", orders: ["QUOTE_SENT"], steps: [["A-00 cotización 150000", "Reemplaza la cotización anterior"], ["sí", "cotización v2"]], status: { "A-00": "QUOTE_SENT" } },
  { name: "cotizar en reparación pide nueva aprobación", orders: ["IN_REPAIR"], steps: [["A-00 cotización 250000"], ["sí", "✅"]], status: { "A-00": "QUOTE_SENT" } },
  { name: "cotizar un equipo listo se rechaza", orders: ["READY"], steps: [["A-00 cotización 100000", "no se puede cotizar"]], pending: 0 },
  { name: "cotizar un equipo entregado: cerrado", orders: ["DELIVERED"], steps: [["A-00 cotización 100000", "ya está cerrado"]], pending: 0 },

  // ───────────── Aprobar / rechazar (18-25)
  { name: "aprobó → reparación", orders: ["QUOTE_SENT"], steps: [["A-00 el cliente aprobó", "aprobó la cotización"], ["sí", "pasa a reparación"]], status: { "A-00": "IN_REPAIR" } },
  { name: "«aceptó la cotización»", orders: ["QUOTE_SENT"], steps: [["A-00 aceptó la cotización"], ["sí"]], status: { "A-00": "IN_REPAIR" } },
  { name: "«dijo que sí»", orders: ["QUOTE_SENT"], steps: [["A-00 el cliente dijo que sí"], ["sí"]], status: { "A-00": "IN_REPAIR" } },
  { name: "rechazó → devolver", orders: ["QUOTE_SENT"], steps: [["A-00 rechazó", "rechazó la cotización"], ["sí", "queda listo para devolver"]], status: { "A-00": "RETURN_READY" } },
  { name: "«no aceptó» es rechazo, no aprobación", orders: ["QUOTE_SENT"], steps: [["A-00 no aceptó"], ["sí"]], status: { "A-00": "RETURN_READY" } },
  { name: "«no quiso» es rechazo", orders: ["QUOTE_SENT"], steps: [["A-00 no quiso"], ["sí"]], status: { "A-00": "RETURN_READY" } },
  { name: "aprobar sin cotización enviada se rechaza", orders: ["RECEIVED"], steps: [["A-00 aprobó", "no tiene una cotización esperando respuesta"]], pending: 0 },
  { name: "rechazar un equipo en reparación se rechaza", orders: ["IN_REPAIR"], steps: [["A-00 rechazó", "no tiene una cotización"]], pending: 0 },

  // ───────────── Listo / entregado (26-36)
  { name: "listo", orders: ["IN_REPAIR"], steps: [["A-00 listo", "reparado y listo para retirar"], ["sí", "listo para retirar"]], status: { "A-00": "READY" } },
  { name: "«reparada»", orders: ["IN_REPAIR"], steps: [["A-00 ya quedó reparada"], ["sí"]], status: { "A-00": "READY" } },
  { name: "listo sin haber aprobado se rechaza", orders: ["RECEIVED"], steps: [["A-00 listo", "solo un equipo en reparación"]], pending: 0 },
  { name: "listo con cotización pendiente se rechaza", orders: ["QUOTE_SENT"], steps: [["A-00 listo", "solo un equipo en reparación"]], pending: 0 },
  { name: "entregado", orders: ["READY"], steps: [["A-00 entregado", "entregado"], ["sí", "entregado"]], status: { "A-00": "DELIVERED" } },
  { name: "«el cliente lo recogió»", orders: ["READY"], steps: [["A-00 el cliente lo recogió"], ["sí"]], status: { "A-00": "DELIVERED" } },
  { name: "entregar un devuelto sin reparar", orders: ["RETURN_READY"], steps: [["A-00 entregado"], ["sí"]], status: { "A-00": "DELIVERED" } },
  {
    name: "entrega con saldo: avisa y cobra el saldo",
    orders: [{ stage: "IN_REPAIR" }],
    steps: [["A-00 abono 40 mil recibido"], ["sí"], ["A-00 listo"], ["sí"], ["A-00 entregado", "Saldo por cobrar: $60.000"], ["sí", "Saldo cobrado: $60.000"]],
    status: { "A-00": "DELIVERED" },
  },
  { name: "«listo y entregado» en la misma línea es ambiguo", orders: ["IN_REPAIR"], steps: [["A-00 listo y entregado", "¿Quedó listo o ya se entregó"]], pending: 0 },
  { name: "entregar uno en reparación se rechaza", orders: ["IN_REPAIR"], steps: [["A-00 entregado", "solo un equipo listo para retirar"]], pending: 0 },

  // ───────────── Devolver sin reparar (37-41)
  {
    name: "devolver sin reparar guarda el motivo",
    orders: ["RECEIVED"],
    steps: [["A-00 devolver sin reparar, el repuesto no se consigue", "Motivo: el repuesto no se consigue"], ["sí", "devolución sin reparar registrada"]],
    status: { "A-00": "RETURN_READY" },
    check: async (c) => expect((await c.orders())[0]!.returnReason).toContain("repuesto no se consigue"),
  },
  { name: "«no se pudo reparar» desde reparación", orders: ["IN_REPAIR"], steps: [["A-00 no se pudo reparar, la placa está quemada"], ["sí"]], status: { "A-00": "RETURN_READY" } },
  { name: "devolver sin motivo pide el motivo", orders: ["RECEIVED"], steps: [["A-00 devolver", "Dime el motivo"]], pending: 0 },
  { name: "devolver un equipo listo se rechaza", orders: ["READY"], steps: [["A-00 devolver sin reparar, no sirve", "no se puede devolver"]], pending: 0 },
  { name: "devolver con cotización enviada", orders: ["QUOTE_SENT"], steps: [["A-00 devolver sin reparar, cliente no responde"], ["sí"]], status: { "A-00": "RETURN_READY" } },

  // ───────────── Abono (42-49)
  {
    name: "abono recibido",
    orders: ["RECEIVED"],
    steps: [["A-00 abono 50 mil recibido", "abono de $50.000, recibido"], ["sí", "abono de $50.000 recibido"]],
    check: async (c) => {
      const o = (await c.orders())[0]!;
      expect([o.depositAmount, o.depositPaid]).toEqual([50000, true]);
    },
  },
  {
    name: "abono pendiente",
    orders: ["RECEIVED"],
    steps: [["A-00 abono 30.000 pendiente", "pendiente"], ["sí"]],
    check: async (c) => expect([(await c.orders())[0]!.depositAmount, (await c.orders())[0]!.depositPaid]).toEqual([30000, false]),
  },
  { name: "abono con monto sin estado pregunta el estado", orders: ["RECEIVED"], steps: [["A-00 abono 50000", "«recibido» o «pendiente»"]], pending: 0 },
  { name: "abono sin nada pregunta cuánto", orders: ["RECEIVED"], steps: [["A-00 abono", "¿De cuánto es el abono"]], pending: 0 },
  { name: "«abono recibido» sin abono previo pide el monto", orders: ["RECEIVED"], steps: [["A-00 abono recibido", "no tiene abono registrado"]], pending: 0 },
  {
    name: "«abono recibido» marca pagado el abono pendiente que ya existía",
    orders: [{ stage: "RECEIVED", deposit: { amount: 40000, paid: false } }],
    steps: [["A-00 abono recibido", "$40.000"], ["sí"]],
    check: async (c) => expect((await c.orders())[0]!.depositPaid).toBe(true),
  },
  { name: "abono con dos montos es ambiguo", orders: ["RECEIVED"], steps: [["A-00 abono 30 mil y 20 mil recibido", "varios montos"]], pending: 0 },

  // ───────────── Fecha límite (50-57)
  {
    name: "lo necesita para mañana",
    orders: ["RECEIVED"],
    steps: [["A-00 lo necesita para mañana", "mañana"], ["sí", "fecha límite"]],
    check: async (c) => expect((await c.orders())[0]!.neededBy?.toISOString().slice(0, 10)).toBe(addDays(c.today, 1)),
  },
  {
    name: "urgente para hoy",
    orders: ["RECEIVED"],
    steps: [["A-00 urgente para hoy"], ["sí"]],
    check: async (c) => expect((await c.orders())[0]!.neededBy?.toISOString().slice(0, 10)).toBe(c.today),
  },
  { name: "en 3 días", orders: ["RECEIVED"], steps: [["A-00 lo necesita en 3 días"], ["sí"]], check: async (c) => expect((await c.orders())[0]!.neededBy?.toISOString().slice(0, 10)).toBe(addDays(c.today, 3)) },
  { name: "fecha dd/mm", orders: ["RECEIVED"], steps: [["A-00 fecha límite 25/12", "25"]], pending: 1 },
  {
    name: "quitar fecha límite",
    orders: [{ stage: "RECEIVED", neededBy: addDays(bogotaDay(new Date()), 2) }],
    steps: [["A-00 quitar fecha límite", "quitar la fecha límite"], ["sí", "se quitó"]],
    check: async (c) => expect((await c.orders())[0]!.neededBy).toBeNull(),
  },
  { name: "fecha que no se entiende", orders: ["RECEIVED"], steps: [["A-00 lo necesita para ayer", "No entendí la fecha"]], pending: 0 },
  { name: "fecha en el pasado se rechaza", orders: ["RECEIVED"], steps: [["A-00 lo necesita para el 01/01/2020"]], pending: 0 },

  // ───────────── Confirmar / descartar (58-72)
  { name: "«sí» sin nada pendiente", steps: [["sí", "No tengo nada pendiente"]] },
  { name: "«no» descarta y no cambia nada", orders: ["RECEIVED"], steps: [["A-00 cotización 100000"], ["no", "descarté"]], status: { "A-00": "RECEIVED" }, pending: 0 },
  { name: "«SÍ!» en mayúsculas y con signo", orders: ["RECEIVED"], steps: [["A-00 cotización 100000"], ["SÍ!", "✅"]], status: { "A-00": "QUOTE_SENT" } },
  { name: "«dale» confirma", orders: ["RECEIVED"], steps: [["A-00 cotización 100000"], ["dale"]], status: { "A-00": "QUOTE_SENT" } },
  {
    name: "doble «sí» seguido: se ejecuta una sola vez",
    orders: ["RECEIVED"],
    steps: [["A-00 cotización 100000"], ["sí", "✅"], ["sí", "No tengo nada pendiente"]],
    check: async (c) => expect(await prisma.quote.count({ where: { order: { tenantId: c.tenantId } } })).toBe(1),
  },
  { name: "«sí A-01» confirma solo ese equipo", orders: ["RECEIVED", "RECEIVED"], steps: [["A-00 cotización 100000"], ["A-01 cotización 200000"], ["sí A-00"]], status: { "A-00": "QUOTE_SENT", "A-01": "RECEIVED" }, pending: 1 },
  { name: "«no A-01» descarta solo ese equipo", orders: ["RECEIVED", "RECEIVED"], steps: [["A-00 cotización 100000"], ["A-01 cotización 200000"], ["no A-01"]], status: { "A-00": "RECEIVED", "A-01": "RECEIVED" }, pending: 1 },
  { name: "«sí A-09» sin pendiente de ese equipo", orders: ["RECEIVED"], steps: [["A-00 cotización 100000"], ["sí A-09", "No tengo nada pendiente de A-09"]], status: { "A-00": "RECEIVED" }, pending: 1 },
  { name: "/cancelar descarta todo", orders: ["RECEIVED", "RECEIVED"], steps: [["A-00 cotización 100000"], ["A-01 cotización 200000"], ["/cancelar", "descarté"]], pending: 0 },
  { name: "/cancelar sin nada", steps: [["/cancelar", "No había nada pendiente"]] },
  { name: "«sí» sin código confirma solo el último mensaje", orders: ["RECEIVED", "RECEIVED"], steps: [["A-00 cotización 100000"], ["A-01 cotización 200000"], ["sí"]], status: { "A-00": "RECEIVED", "A-01": "QUOTE_SENT" }, pending: 1 },
  {
    name: "lo pendiente caduca a los 30 minutos",
    orders: ["RECEIVED"],
    steps: [["A-00 cotización 100000"]],
    check: async (c) => {
      offsetMs = 31 * 60_000;
      try {
        await c.say("sí");
        expect(c.sent.at(-1)).toContain("No tengo nada pendiente");
        expect((await c.order("A-00")).status).toBe("RECEIVED");
      } finally {
        offsetMs = 0;
      }
    },
  },
  {
    name: "si el equipo cambió antes del «sí», avisa y no hace nada",
    orders: ["QUOTE_SENT"],
    steps: [["A-00 aprobó"]],
    check: async (c) => {
      await prisma.order.updateMany({ where: { tenantId: c.tenantId }, data: { status: "READY" } });
      await c.say("sí");
      expect(c.sent.at(-1)).toContain("⚠️");
      expect((await c.order("A-00")).status).toBe("READY");
      expect(await c.pending()).toBe(0);
    },
  },

  // ───────────── Varias líneas (73-80)
  { name: "dos equipos en un mensaje", orders: ["RECEIVED", "RECEIVED"], steps: [["A-00 cotización 100000\nA-01 cotización 200000", "1)", "2)"], ["sí", "A-00", "A-01"]], status: { "A-00": "QUOTE_SENT", "A-01": "QUOTE_SENT" } },
  { name: "«A-00 y A-01 listos»", orders: ["IN_REPAIR", "IN_REPAIR"], steps: [["A-00 y A-01 listos", "1)", "2)"], ["sí"]], status: { "A-00": "READY", "A-01": "READY" } },
  { name: "una línea buena y una ilegible: confirma solo la buena", orders: ["RECEIVED"], steps: [["A-00 cotización 100000\nblah blah", "⚠️", "1)"], ["sí"]], status: { "A-00": "QUOTE_SENT" } },
  { name: "máximo 10 líneas por mensaje", orders: ["RECEIVED"], steps: [[Array(12).fill("A-00 cotización 100000").join("\n"), "10)", "!11)"]] },
  { name: "acción con datos para dos equipos en una línea", orders: ["RECEIVED", "RECEIVED"], steps: [["A-00 y A-01 cotización 100000", "de a un equipo por línea"]], pending: 0 },
  { name: "líneas en blanco y espacios sobrantes", orders: ["RECEIVED", "RECEIVED"], steps: [["\n\n  A-00 cotización 100000  \n\n\n   A-01 cotización 200000\n\n", "2)"]], pending: 2 },
  { name: "dos acciones del mismo equipo en un mensaje", orders: ["RECEIVED"], steps: [["A-00 cotización 100000\nA-00 lo necesita para mañana", "2)"], ["sí"]], status: { "A-00": "QUOTE_SENT" }, check: async (c) => expect((await c.orders())[0]!.neededBy).not.toBeNull() },
  { name: "cotizar y aprobar en el mismo mensaje: lo segundo se rechaza por etapa", orders: ["RECEIVED"], steps: [["A-00 cotización 100000\nA-00 aprobó", "no tiene una cotización esperando respuesta", "1)"]], pending: 1 },

  // ───────────── Registro con plantilla (81-97)
  {
    name: "/nuevo: plantilla llena → confirma → equipo registrado",
    steps: [["/nuevo", "Copia la plantilla"], [TPL(), "Registrar equipo de Laura Gómez", "300 123 4567", "Nevera Samsung RT38"], ["sí", "Equipo registrado: A-00"]],
    check: async (c) => {
      const o = (await c.orders())[0]!;
      expect([o.code, o.status, o.customer.fullName, o.customer.phone]).toEqual(["A-00", "RECEIVED", "Laura Gómez", "+573001234567"]);
    },
  },
  { name: "registro mínimo (solo obligatorios)", steps: [[TPL({ Marca: "", Modelo: ""}), "Registrar equipo"], ["sí", "A-00"]] },
  { name: "sin autorización de datos no se registra", steps: [[TPL({ "Autorizó datos": "" }), "Autorizó datos: falta"]], pending: 0, check: async (c) => expect(await c.orders()).toHaveLength(0) },
  { name: "autorización «no» → no se registra (Ley 1581)", steps: [[TPL({ "Autorizó datos": "no" }), "Ley 1581"]], pending: 0 },
  { name: "celular inválido", steps: [[TPL({ Celular: "12345" }), "Celular"]], pending: 0 },
  { name: "nombre sin apellido", steps: [[TPL({ Nombre: "Laura" }), "Nombre"]], pending: 0 },
  { name: "todos los errores juntos", steps: [[TPL({ Nombre: "Laura", Celular: "999", Falla: "" }), "Nombre", "Celular", "Falla"]], pending: 0 },
  { name: "dos registros en un mensaje", steps: [[`${TPL()}\n\n${TPL({ Nombre: "Pedro Ruiz", Celular: "3109876543", Equipo: "Lavadora" })}`, "1)", "2)"], ["sí", "A-00", "A-01"]], check: async (c) => expect(await c.orders()).toHaveLength(2) },
  { name: "un registro bueno y uno malo: solo el bueno", steps: [[`${TPL()}\n\n${TPL({ Nombre: "Pedro", Celular: "1" })}`, "1)", "Registro 2"], ["sí", "A-00"]], check: async (c) => expect(await c.orders()).toHaveLength(1) },
  {
    name: "con abono y fecha",
    steps: [[TPL({ Abono: "50 mil recibido", "Para cuándo": "mañana" }), "Abono: $50.000", "Lo necesita"], ["sí", "A-00"]],
    check: async (c) => {
      const o = (await c.orders())[0]!;
      expect([o.depositAmount, o.depositPaid, o.neededBy?.toISOString().slice(0, 10)]).toEqual([50000, true, addDays(c.today, 1)]);
    },
  },
  { name: "lo trae otra persona", steps: [[TPL({ "Lo trae": "Pedro Gómez 3101234567" }), "Lo trae: Pedro Gómez · 310 123 4567"], ["sí", "A-00"]] },
  {
    name: "cliente que ya autorizó: puede omitir la autorización",
    steps: [[TPL(), "Registrar"], ["sí", "A-00"], [TPL({ "Autorizó datos": "", Equipo: "Televisor" }), "Registrar equipo de Laura Gómez"], ["sí", "A-01"]],
  },
  { name: "clave desconocida avisa", steps: [[TPL({ Color: "rojo" }), "No reconozco", "Color"]] },
  { name: "celular con +57 y espacios", steps: [[TPL({ Celular: "+57 300 123 4567" }), "300 123 4567"], ["sí", "A-00"]] },
  { name: "claves en mayúsculas y «Sí» con tilde", steps: [[TPL().replace("Nombre:", "NOMBRE:").replace("Autorizó datos: Sí", "AUTORIZO DATOS: Sí"), "Registrar"], ["sí", "A-00"]] },
  { name: "abono inválido", steps: [[TPL({ Abono: "mucho" }), "Abono"]], pending: 0 },
  { name: "fecha inválida en la plantilla", steps: [[TPL({ "Para cuándo": "ayer" }), "Para cuándo"]], pending: 0 },

  // ───────────── Robustez y seguridad (98-100+)
  { name: "texto sin código", steps: [["hola buenas", "No encontré el código"]], pending: 0 },
  { name: "código solo, sin acción", orders: ["RECEIVED"], steps: [["A-00", "No entendí qué pasó"]], pending: 0 },
  { name: "mensaje gigante no tumba el bot", orders: ["RECEIVED"], steps: [["A-00 cotización 100000 " + "x".repeat(6000), "A-00"]] },
  { name: "intento de inyección SQL se trata como texto", orders: ["RECEIVED"], steps: [["A-00'; DROP TABLE \"Order\";--", "No entendí"]], check: async (c) => expect(await c.orders()).toHaveLength(1) },
  { name: "HTML en la falla se guarda como texto y la respuesta no es HTML", steps: [[TPL({ Falla: "<b>no enciende</b> <script>x</script>" }), "Registrar"], ["sí", "A-00"]] },
  { name: "comando con @bot y en mayúsculas", steps: [["/AYUDA@cetronik_taller_bot", "Hola Daniel"], ["/start", "Hola Daniel"]] },
  {
    name: "otro chat/negocio no ve ni confirma lo pendiente",
    orders: ["RECEIVED"],
    steps: [["A-00 cotización 100000"]],
    check: async (c) => {
      const other = await newCtx();
      await other.say("sí");
      expect(other.sent.at(-1)).toContain("No tengo nada pendiente");
      expect(await c.pending()).toBe(1);
      expect((await c.order("A-00")).status).toBe("RECEIVED");
    },
  },
  {
    name: "Telegram caído al confirmar: la acción igual se ejecuta una vez",
    failSend: true,
    orders: ["RECEIVED"],
    steps: [],
    check: async (c) => {
      await c.say("A-00 cotización 100000");
      await c.say("sí");
      await c.say("sí");
      expect((await c.order("A-00")).status).toBe("QUOTE_SENT");
      expect(await prisma.quote.count({ where: { order: { tenantId: c.tenantId } } })).toBe(1);
    },
  },
  { name: "«COTIZACIÓN» en mayúsculas con tilde", orders: ["RECEIVED"], steps: [["A-00 COTIZACIÓN 120.000", "$120.000"]], pending: 1 },
];

// Los de «Telegram caído» no pueden mirar respuestas: se preparan sin enviar. El resto usa el chat normal.
describe("100 escenarios de punta a punta del bot", () => {
  it("son exactamente 100", () => expect(S).toHaveLength(100));

  it.each(S.map((s, i) => [String(i + 1).padStart(3, "0"), s.name, s] as const))("#%s %s", async (_n, _name, s) => {
    const c = await newCtx(s.failSend);
    if (s.orders) await setup(c, s.orders);
    for (const [msg, ...expects] of s.steps) {
      const from = c.sent.length;
      await c.say(msg);
      const reply = squash(c.sent.slice(from).join("\n"));
      expect(reply.length, `sin respuesta a «${msg.slice(0, 40)}»`).toBeGreaterThan(0);
      for (const e of expects) {
        if (e.startsWith("!")) expect(reply, `no debía decir «${e.slice(1)}»`).not.toContain(squash(e.slice(1)));
        else expect(reply, `debía decir «${e}»\nrespuesta: ${c.sent.slice(from).join("\n")}`).toContain(squash(e));
      }
    }
    for (const [code, status] of Object.entries(s.status ?? {})) expect((await c.order(code)).status, `estado de ${code}`).toBe(status);
    if (s.pending !== undefined) expect(await c.pending(), "pendientes").toBe(s.pending);
    await s.check?.(c);
  });
});

afterAll(() => prisma.$disconnect());
