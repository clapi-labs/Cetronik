import type { Prisma, PrismaClient } from "@prisma/client";
import { normalizeColombianMobile } from "../domain/phone.js";
import { urgencyOf, URGENCY_RANK, validateNeededBy } from "../domain/urgency.js";
import { DomainError } from "../errors.js";
import { money } from "../messages/templates.js";
import { bogotaDay } from "../services/dashboard.js";
import { changeStatus, createOrder, setDeposit, setNeededBy } from "../services/orders.js";
import { answerQuote, sendQuote } from "../services/quotes.js";
import type { TelegramMessage } from "../webhooks/routes.js";
import { orderButtons, orderCard, prettyPhone, STATUS_LABEL, urgencyMark, type OrderWithCustomer } from "./format.js";
import { cleanText, isSkip, parseDay, parseMoney, parseOrderCode, parseYesNo, splitNameAndPhone } from "./parse.js";
import type { Button, TelegramApi } from "./telegram.js";

/**
 * Bot de Telegram de Daniel: SOLO registrar equipos y pasar las etapas (docs/ARCHITECTURE.md).
 * Todo lo que llega aquí ya pasó el secret token, el chat autorizado y la deduplicación (webhooks/routes.ts).
 * Las reglas de negocio no viven aquí: se llaman los mismos servicios que usa el portal.
 */

export interface BotDeps {
  prisma: PrismaClient;
  api: TelegramApi;
  log?: (message: string) => void;
  now?: () => Date;
}

interface Env extends BotDeps {
  tenantId: string;
  chatId: string;
}

type Data = Record<string, unknown>;
interface Msg {
  text: string;
  buttons?: Button[][];
}

/** Un asistente a medias se abandona tras este tiempo: Daniel no debe contestar sin querer una pregunta de ayer. */
const SESSION_TTL_MS = 30 * 60_000;
const CLOSED = ["DELIVERED", "RECYCLED"] as const;

const str = (d: Data, k: string): string | undefined => (typeof d[k] === "string" ? d[k] : undefined);
const num = (d: Data, k: string): number | undefined => (typeof d[k] === "number" ? d[k] : undefined);

const skipBtn = (state: string, text = "Omitir"): Button => ({ text, data: `w:${state}:skip` });
const yesNo = (state: string, yes = "Sí", no = "No"): Button[] => [
  { text: yes, data: `w:${state}:yes` },
  { text: no, data: `w:${state}:no` },
];
const cancelRow: Button[] = [{ text: "✖ Cancelar", data: "cmd:cancel" }];

const MENU: Button[][] = [
  [{ text: "➕ Registrar equipo", data: "cmd:new" }],
  [
    { text: "📋 Equipos", data: "cmd:list" },
    { text: "📊 Resumen", data: "cmd:summary" },
  ],
];

const HELP = [
  "Hola Daniel. Esto es lo que puedo hacer:",
  "",
  "/nuevo · registrar un equipo",
  "/equipos · equipos en el taller (los urgentes primero)",
  "/resumen · cuántos hay en cada etapa",
  "A-05 · escribe un código para ver ese equipo y pasarlo de etapa",
  "/cancelar · dejar lo que estés haciendo",
  "",
  "Los avisos a los clientes salen solos según la etapa. Lo demás (chats, contabilidad, gastos) está en el portal.",
].join("\n");

// ---------------------------------------------------------------------------------------------
// Sesión

async function loadSession(env: Env, now: Date): Promise<{ state: string; data: Data }> {
  const row = await env.prisma.botSession.findUnique({ where: { tenantId_chatId: { tenantId: env.tenantId, chatId: env.chatId } } });
  if (!row || row.state === "idle" || now.getTime() - row.updatedAt.getTime() > SESSION_TTL_MS) return { state: "idle", data: {} };
  return { state: row.state, data: (row.data ?? {}) as Data };
}

async function saveSession(env: Env, state: string, data: Data) {
  const json = data as Prisma.InputJsonValue;
  await env.prisma.botSession.upsert({
    where: { tenantId_chatId: { tenantId: env.tenantId, chatId: env.chatId } },
    create: { tenantId: env.tenantId, chatId: env.chatId, state, data: json },
    update: { state, data: json },
  });
}

const reset = (env: Env) => saveSession(env, "idle", {});

/** Enviar nunca debe tumbar el procesamiento: la acción ya se hizo y un reintento la repetiría. */
async function say(env: Env, text: string, buttons?: Button[][]) {
  try {
    await env.api.send(env.chatId, text, buttons);
  } catch (e) {
    env.log?.(`No se pudo enviar el mensaje de Telegram: ${(e as Error).message}`);
  }
}
const sayMsg = (env: Env, m: Msg) => say(env, m.text, m.buttons);

// ---------------------------------------------------------------------------------------------
// Consultas

async function findOrder(env: Env, code: string): Promise<OrderWithCustomer | null> {
  const where = { tenantId: env.tenantId, code };
  const active = await env.prisma.order.findFirst({ where: { ...where, status: { notIn: [...CLOSED] } }, include: { customer: true } });
  if (active) return active;
  return env.prisma.order.findFirst({ where, orderBy: { receivedAt: "desc" }, include: { customer: true } });
}

async function paidOf(env: Env, orderId: string): Promise<number> {
  const r = await env.prisma.payment.aggregate({ where: { orderId }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}

const todayOf = (env: Env) => bogotaDay((env.now ?? (() => new Date()))());

async function showOrder(env: Env, order: OrderWithCustomer, prefix?: string) {
  const card = orderCard(order, todayOf(env), await paidOf(env, order.id));
  await say(env, prefix ? `${prefix}\n\n${card}` : card, orderButtons(order));
}

async function listOrders(env: Env, onlyUrgent: boolean) {
  const today = todayOf(env);
  const orders = await env.prisma.order.findMany({
    where: { tenantId: env.tenantId, status: { notIn: [...CLOSED] } },
    include: { customer: true },
    orderBy: { receivedAt: "desc" },
  });
  const ranked = orders
    .map((o) => ({ o, u: urgencyOf(o.neededBy ? o.neededBy.toISOString().slice(0, 10) : null, o.status, today) }))
    .filter((x) => !onlyUrgent || (x.u !== null && x.u !== "SCHEDULED"))
    .sort((a, b) => (a.u ? URGENCY_RANK[a.u] : 9) - (b.u ? URGENCY_RANK[b.u] : 9));
  if (!ranked.length) return say(env, onlyUrgent ? "No hay equipos urgentes. 🎉" : "No hay equipos en el taller.", MENU);
  const shown = ranked.slice(0, 15);
  const lines = shown.map(({ o }) => `${urgencyMark(o, today) || "•"} ${o.code} · ${o.deviceType}${o.brand ? ` ${o.brand}` : ""} · ${STATUS_LABEL[o.status]} · ${o.customer.fullName}`);
  const more = ranked.length > shown.length ? `\n\nY ${ranked.length - shown.length} más: míralos en el portal.` : "";
  const buttons: Button[][] = [];
  for (let i = 0; i < shown.length; i += 3) buttons.push(shown.slice(i, i + 3).map(({ o }) => ({ text: o.code, data: `a:view:${o.code}` })));
  await say(env, `${onlyUrgent ? "Urgentes" : "En el taller"} (${ranked.length}):\n\n${lines.join("\n")}${more}`, buttons);
}

async function summary(env: Env) {
  const today = todayOf(env);
  const grouped = await env.prisma.order.groupBy({ by: ["status"], where: { tenantId: env.tenantId, status: { notIn: [...CLOSED] } }, _count: true });
  const count = (s: keyof typeof STATUS_LABEL) => grouped.find((g) => g.status === s)?._count ?? 0;
  const active = await env.prisma.order.findMany({ where: { tenantId: env.tenantId, status: { in: ["RECEIVED", "QUOTE_SENT", "IN_REPAIR"] }, neededBy: { not: null } } });
  const pressing = active.filter((o) => {
    const u = urgencyOf(o.neededBy ? o.neededBy.toISOString().slice(0, 10) : null, o.status, today);
    return u === "OVERDUE" || u === "TODAY" || u === "SOON";
  }).length;
  const lines = [
    "Resumen del taller:",
    `• En revisión: ${count("RECEIVED")}`,
    `• Esperando respuesta del cliente: ${count("QUOTE_SENT")}`,
    `• En reparación: ${count("IN_REPAIR")}`,
    `• Listos para retirar: ${count("READY") + count("RETURN_READY")}`,
    pressing ? `\n🟠 Urgentes: ${pressing} (/urgentes)` : "",
  ];
  await say(env, lines.filter((l) => l !== "").join("\n"), MENU);
}

// ---------------------------------------------------------------------------------------------
// Asistente: registrar un equipo

type StepResult = { patch?: Data; next: string } | { error: string };
interface Step {
  ask(d: Data, env: Env): Msg;
  accept(text: string, d: Data, env: Env): StepResult;
}

const required = (what: string, text: string, max = 80): { value: string } | { error: string } => {
  const v = cleanText(text, max);
  return v.length >= 2 ? { value: v } : { error: `Escribe ${what}.` };
};

const optional = (key: string, next: string, max = 80) => (text: string): StepResult => (isSkip(text) ? { next } : { patch: { [key]: cleanText(text, max) }, next });

const NEW_STEPS: Record<string, Step> = {
  "new.name": {
    ask: () => ({ text: "Nuevo equipo. ¿Nombre completo del cliente? (nombre y apellido)", buttons: [cancelRow] }),
    accept(text) {
      const v = cleanText(text, 120);
      return v.split(" ").length >= 2 && !/\d/.test(v) ? { patch: { name: v }, next: "new.phone" } : { error: "Necesito nombre y apellido, sin números. Ej: María Gómez" };
    },
  },
  "new.phone": {
    ask: (d) => ({ text: `¿Celular de ${str(d, "name")}? (10 dígitos, empieza por 3)`, buttons: [cancelRow] }),
    accept(text) {
      const p = normalizeColombianMobile(text);
      return p ? { patch: { phone: p }, next: "new.type" } : { error: "Ese celular no es válido: deben ser 10 dígitos y empezar por 3. Ej: 300 123 4567" };
    },
  },
  "new.type": {
    ask: () => ({ text: "¿Qué equipo es? (lavadora, nevera, televisor…)", buttons: [cancelRow] }),
    accept(text) {
      const r = required("qué equipo es", text, 60);
      return "error" in r ? r : { patch: { type: r.value }, next: "new.brand" };
    },
  },
  "new.brand": {
    ask: () => ({ text: "¿Marca?", buttons: [[skipBtn("new.brand", "Sin marca")], cancelRow] }),
    accept: optional("brand", "new.model", 60),
  },
  "new.model": {
    ask: () => ({ text: "¿Modelo?", buttons: [[skipBtn("new.model", "Sin modelo")], cancelRow] }),
    accept: optional("model", "new.fault", 60),
  },
  "new.fault": {
    ask: () => ({ text: "¿Qué falla reporta el cliente?", buttons: [cancelRow] }),
    accept(text) {
      const r = required("la falla", text, 300);
      return "error" in r ? r : { patch: { fault: r.value }, next: "new.accessories" };
    },
  },
  "new.accessories": {
    ask: () => ({ text: "¿Trae accesorios? (cables, control, tapa…)", buttons: [[skipBtn("new.accessories", "Ninguno")], cancelRow] }),
    accept: optional("accessories", "new.by", 200),
  },
  "new.by": {
    ask: () => ({
      text: "¿Quién trae el equipo? Si es otra persona, escribe su nombre y celular. Si es el mismo cliente, toca el botón.",
      buttons: [[skipBtn("new.by", "El mismo cliente")], cancelRow],
    }),
    accept(text) {
      if (isSkip(text)) return { next: "new.deposit" };
      const { name, phone } = splitNameAndPhone(text);
      if (name.length < 2) return { error: "Escribe el nombre de quien lo trae (y su celular si lo tienes)." };
      const normalized = phone ? normalizeColombianMobile(phone) : null;
      return { patch: { byName: name, ...(normalized ? { byPhone: normalized } : {}) }, next: "new.deposit" };
    },
  },
  "new.deposit": {
    ask: () => ({ text: "¿Deja abono? Escribe el monto (ej. 50.000).", buttons: [[skipBtn("new.deposit", "Sin abono")], cancelRow] }),
    accept(text) {
      if (isSkip(text)) return { next: "new.needed" };
      const amount = parseMoney(text);
      return amount ? { patch: { depositAmount: amount }, next: "new.depositPaid" } : { error: "No entendí el monto. Escríbelo en pesos, ej: 50.000 o 50 mil." };
    },
  },
  "new.depositPaid": {
    ask: (d) => ({ text: `¿Ya recibiste el abono de ${money(num(d, "depositAmount") ?? 0)}?`, buttons: [yesNo("new.depositPaid", "Sí, recibido", "Aún no"), cancelRow] }),
    accept(text) {
      const v = parseYesNo(text);
      return v === null ? { error: "Responde sí o no." } : { patch: { depositPaid: v }, next: "new.needed" };
    },
  },
  "new.needed": {
    ask: () => ({
      text: "¿Para cuándo lo necesita el cliente? (hoy, mañana, viernes, 25/12)",
      buttons: [[skipBtn("new.needed", "Sin fecha límite")], cancelRow],
    }),
    accept(text, _d, env) {
      if (isSkip(text)) return { next: "new.consent" };
      const today = todayOf(env);
      const day = parseDay(text, today);
      if (!day) return { error: "No entendí la fecha. Prueba con: hoy, mañana, viernes o 25/12." };
      const bad = validateNeededBy(day, today);
      return bad ? { error: bad } : { patch: { neededBy: day }, next: "new.consent" };
    },
  },
  "new.consent": {
    ask: (d) => ({
      text: `Antes de registrarlo: ¿le leíste a ${str(d, "name")} el aviso de privacidad y autorizó el tratamiento de sus datos?`,
      buttons: [yesNo("new.consent", "Sí, autorizó", "No autorizó"), cancelRow],
    }),
    accept(text) {
      const v = parseYesNo(text);
      return v === null ? { error: "Responde sí o no." } : v ? { patch: { consent: true }, next: "new.confirm" } : { next: "new.refused" };
    },
  },
  "new.confirm": {
    ask: (d, env) => ({ text: `Revisa y confirma:\n\n${registrationSummary(d, todayOf(env))}`, buttons: [yesNo("new.confirm", "✅ Registrar", "✖ Cancelar")] }),
    accept(text) {
      const v = parseYesNo(text);
      return v === null ? { error: "Toca «Registrar» o «Cancelar»." } : { next: v ? "new.create" : "new.cancelled" };
    },
  },
};

function registrationSummary(d: Data, today: string): string {
  const lines = [
    `Cliente: ${str(d, "name")} · ${prettyPhone(str(d, "phone") ?? "")}`,
    `Equipo: ${[str(d, "type"), str(d, "brand"), str(d, "model")].filter(Boolean).join(" ")}`,
    `Falla: ${str(d, "fault")}`,
  ];
  if (str(d, "accessories")) lines.push(`Accesorios: ${str(d, "accessories")}`);
  if (str(d, "byName")) lines.push(`Lo trae: ${str(d, "byName")}${str(d, "byPhone") ? ` · ${prettyPhone(str(d, "byPhone")!)}` : ""}`);
  const amount = num(d, "depositAmount");
  if (amount) lines.push(`Abono: ${money(amount)} · ${d.depositPaid === true ? "recibido" : "pendiente"}`);
  if (str(d, "neededBy")) lines.push(`Lo necesita: ${str(d, "neededBy")}${str(d, "neededBy") === today ? " (hoy)" : ""}`);
  return lines.join("\n");
}

/** Entra a un paso del asistente: lo guarda y hace la pregunta. Algunos pasos se resuelven solos. */
async function enter(env: Env, state: string, data: Data): Promise<void> {
  if (state === "new.consent") {
    // Quien ya autorizó antes no vuelve a firmar en cada equipo.
    const known = await env.prisma.customer.findFirst({
      where: { tenantId: env.tenantId, phone: str(data, "phone"), fullName: str(data, "name"), consentAt: { not: null }, anonymizedAt: null },
    });
    if (known) return enter(env, "new.confirm", { ...data, consent: true });
  }
  if (state === "new.refused") {
    await reset(env);
    return say(
      env,
      "Sin la autorización de datos no puedo registrar el equipo (Ley 1581). Léele el aviso de privacidad al cliente y vuelve a empezar con /nuevo.",
      MENU,
    );
  }
  if (state === "new.cancelled") {
    await reset(env);
    return say(env, "Listo, no registré nada.", MENU);
  }
  if (state === "new.create") return createFromSession(env, data);
  await saveSession(env, state, data);
  await sayMsg(env, NEW_STEPS[state]!.ask(data, env));
}

async function createFromSession(env: Env, d: Data) {
  try {
    const order = await createOrder(env.prisma, {
      tenantId: env.tenantId,
      customer: { fullName: str(d, "name")!, phone: str(d, "phone")! },
      device: { type: str(d, "type")!, brand: str(d, "brand"), model: str(d, "model"), fault: str(d, "fault")!, accessories: str(d, "accessories") },
      deliveredBy: str(d, "byName") ? { name: str(d, "byName")!, phone: str(d, "byPhone") } : undefined,
      deposit: num(d, "depositAmount") ? { amount: num(d, "depositAmount")!, paid: d.depositPaid === true } : undefined,
      neededBy: str(d, "neededBy") ?? null,
      consent: { channel: "VERBAL_LOCAL" },
    });
    await reset(env);
    await say(env, `✅ Equipo registrado.\n\nCódigo: ${order.code}\nEscríbelo en la cinta del equipo.\n\nEl aviso con el código para el cliente queda programado.`, [
      [{ text: `Ver ${order.code}`, data: `a:view:${order.code}` }],
      [{ text: "➕ Registrar otro", data: "cmd:new" }],
    ]);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    await reset(env);
    await say(env, `⚠️ No se pudo registrar: ${e.message}\nEmpieza de nuevo con /nuevo.`, MENU);
  }
}

// ---------------------------------------------------------------------------------------------
// Acciones sobre una orden

type Action = (env: Env, order: OrderWithCustomer) => Promise<void>;

const ASK: Record<string, { state: string; text: string; skip?: string }> = {
  quote: { state: "quote.labor", text: "Cotización. ¿Cuánto es la mano de obra? (escribe 0 si no hay)" },
  return: { state: "return.reason", text: "¿Por qué se devuelve sin reparar? (ej. no tiene solución, repuesto no disponible)" },
  deposit: { state: "deposit.amount", text: "¿Monto del abono? (ej. 50.000)" },
  needed: { state: "needed.date", text: "¿Para cuándo lo necesita el cliente? (hoy, mañana, viernes, 25/12)", skip: "Quitar fecha límite" },
};

const ACTIONS: Record<string, Action> = {
  view: (env, o) => showOrder(env, o),
  async approve(env, o) {
    const r = await answerQuote(env.prisma, o.id, { kind: "APPROVE" });
    await showOrder(env, await reload(env, r.code), "✅ Quedó aprobada: el equipo pasa a reparación.");
  },
  async reject(env, o) {
    const r = await answerQuote(env.prisma, o.id, { kind: "REJECT" });
    await showOrder(env, await reload(env, r.code), "❌ Quedó rechazada: el equipo queda listo para devolver. El aviso al cliente queda programado.");
  },
  async ready(env, o) {
    const r = await changeStatus(env.prisma, o.id, "READY", { note: "Marcado como terminado por Telegram" });
    await showOrder(env, await reload(env, r.code), "🔧 Listo para retirar. El aviso al cliente queda programado y empiezan los recordatorios de retiro.");
  },
  async deliver(env, o) {
    const balance = Math.max(0, (o.finalPrice ?? 0) - (await paidOf(env, o.id)));
    await say(env, `¿Confirmas que entregaste ${o.code} a ${o.customer.fullName}?${balance ? `\nSaldo por cobrar: ${money(balance)}.` : ""}`, [
      [{ text: "📦 Sí, entregado", data: `a:deliverok:${o.code}` }, { text: "No", data: `a:view:${o.code}` }],
    ]);
  },
  async deliverok(env, o) {
    const r = await changeStatus(env.prisma, o.id, "DELIVERED", { note: "Entregado, registrado por Telegram" });
    await reset(env);
    await say(env, `📦 ${r.code} entregado. El agradecimiento al cliente queda programado.`, MENU);
  },
  async dpaid(env, o) {
    await setDeposit(env.prisma, o.id, { paid: true });
    await showOrder(env, await reload(env, o.code), "✔ Abono marcado como recibido.");
  },
};

async function reload(env: Env, code: string): Promise<OrderWithCustomer> {
  const o = await findOrder(env, code);
  if (!o) throw new DomainError("Orden no encontrada");
  return o;
}

async function runAction(env: Env, act: string, code: string) {
  const order = await findOrder(env, code);
  if (!order) return say(env, `No encuentro el equipo ${code}.`, MENU);
  const closed = (CLOSED as readonly string[]).includes(order.status);
  if (closed && act !== "view") return say(env, `${code} ya está cerrado (${STATUS_LABEL[order.status]}); no se puede cambiar.`, MENU);
  const ask = ASK[act];
  if (ask) {
    await saveSession(env, ask.state, { code });
    return say(env, ask.text, [...(ask.skip ? [[{ text: ask.skip, data: `w:${ask.state}:skip` }]] : []), cancelRow]);
  }
  const run = ACTIONS[act];
  if (!run) return say(env, "Esa acción ya no existe.", MENU);
  await reset(env);
  await run(env, order);
}

/** Pasos de una sola pregunta que terminan en una acción sobre una orden. */
async function handleActionStep(env: Env, state: string, data: Data, text: string): Promise<boolean> {
  const code = str(data, "code");
  if (!code) return false;
  const order = await findOrder(env, code);
  if (!order) {
    await reset(env);
    await say(env, `No encuentro el equipo ${code}.`, MENU);
    return true;
  }
  const retry = (msg: string) => say(env, `${msg}\n(Escribe /cancelar para dejarlo.)`);

  if (state === "quote.labor" || state === "quote.parts") {
    const zero = isSkip(text) || /^0+$/.test(text.trim());
    const amount = zero ? 0 : parseMoney(text);
    if (amount === null) return void (await retry("No entendí el monto. Escríbelo en pesos, ej: 80.000 o 80 mil.")), true;
    if (state === "quote.labor") {
      await saveSession(env, "quote.parts", { code, labor: amount });
      await say(env, "¿Cuánto en repuestos? (escribe 0 si no hay)", [cancelRow]);
      return true;
    }
    const labor = num(data, "labor") ?? 0;
    await reset(env);
    const quote = await sendQuote(env.prisma, order.id, { laborCost: labor, partsCost: amount });
    await showOrder(
      env,
      await reload(env, code),
      `💲 Cotización v${quote.version} enviada: total ${money(quote.total)} (mano de obra ${money(labor)}, repuestos ${money(amount)}).\nAl cliente se le enviará solo el total, con los botones para aprobar o rechazar.`,
    );
    return true;
  }
  if (state === "return.reason") {
    const reason = cleanText(text, 200);
    if (reason.length < 3) return void (await retry("Escribe el motivo de la devolución.")), true;
    await reset(env);
    await changeStatus(env.prisma, order.id, "RETURN_READY", { note: "Devolución sin reparar, registrada por Telegram", returnReason: reason });
    await showOrder(env, await reload(env, code), "↩️ Listo para devolver sin reparar. El aviso al cliente queda programado y empiezan los recordatorios de retiro.");
    return true;
  }
  if (state === "deposit.amount") {
    const amount = parseMoney(text);
    if (amount === null) return void (await retry("No entendí el monto. Escríbelo en pesos, ej: 50.000 o 50 mil.")), true;
    await saveSession(env, "deposit.paid", { code, amount });
    await say(env, `¿Ya recibiste el abono de ${money(amount)}?`, [yesNo("deposit.paid", "Sí, recibido", "Aún no"), cancelRow]);
    return true;
  }
  if (state === "deposit.paid") {
    const paid = parseYesNo(text);
    if (paid === null) return void (await retry("Responde sí o no.")), true;
    await reset(env);
    await setDeposit(env.prisma, order.id, { amount: num(data, "amount"), paid });
    await showOrder(env, await reload(env, code), `💵 Abono guardado: ${paid ? "recibido" : "pendiente"}.`);
    return true;
  }
  if (state === "needed.date") {
    const today = todayOf(env);
    let day: string | null = null;
    if (!isSkip(text)) {
      day = parseDay(text, today);
      if (!day) return void (await retry("No entendí la fecha. Prueba con: hoy, mañana, viernes o 25/12.")), true;
    }
    await reset(env);
    await setNeededBy(env.prisma, order.id, day);
    await showOrder(env, await reload(env, code), day ? "⏰ Fecha límite guardada." : "⏰ Se quitó la fecha límite.");
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Entrada

const COMMANDS: Record<string, (env: Env, arg: string) => Promise<void>> = {
  async start(env) {
    await reset(env);
    await say(env, HELP, MENU);
  },
  async ayuda(env) {
    await say(env, HELP, MENU);
  },
  async cancelar(env) {
    await reset(env);
    await say(env, "Listo, lo dejé así.", MENU);
  },
  async nuevo(env) {
    await enter(env, "new.name", {});
  },
  async equipos(env) {
    await reset(env);
    await listOrders(env, false);
  },
  async urgentes(env) {
    await reset(env);
    await listOrders(env, true);
  },
  async resumen(env) {
    await reset(env);
    await summary(env);
  },
  async orden(env, arg) {
    const code = parseOrderCode(arg);
    if (!code) return say(env, "Escribe el código, ej: /orden A-05");
    await reset(env);
    const o = await findOrder(env, code);
    return o ? showOrder(env, o) : say(env, `No encuentro el equipo ${code}.`, MENU);
  },
};
COMMANDS.menu = COMMANDS.ayuda!;
COMMANDS.registrar = COMMANDS.nuevo!;
COMMANDS.list = COMMANDS.equipos!;
COMMANDS.summary = COMMANDS.resumen!;
COMMANDS.new = COMMANDS.nuevo!;
COMMANDS.cancel = COMMANDS.cancelar!;

const WORD = { skip: "-", yes: "sí", no: "no" } as const;

async function dispatch(env: Env, msg: TelegramMessage, now: Date) {
  const raw = (msg.callbackData ?? msg.text ?? "").trim();
  if (!raw) return;

  // Comandos: /nuevo, /orden A-05, y los botones del menú (cmd:*).
  // eslint-disable-next-line security/detect-unsafe-regex -- el texto del webhook está limitado a 4096 caracteres
  const cmd = msg.callbackData?.startsWith("cmd:") ? [msg.callbackData.slice(4), ""] : /^\/([a-záéíóúñ_]+)(?:@\w+)?\s*(.*)$/i.exec(raw)?.slice(1);
  if (cmd) {
    const run = COMMANDS[cmd[0]!.toLowerCase()];
    if (run) return run(env, cmd[1] ?? "");
    return say(env, "No conozco ese comando. Mira /ayuda.", MENU);
  }

  if (msg.callbackData) {
    const parts = msg.callbackData.split(":");
    if (parts[0] === "a" && parts[1] && parts[2]) {
      const code = parseOrderCode(parts[2]);
      return code ? runAction(env, parts[1], code) : say(env, "Ese botón ya no aplica.", MENU);
    }
    if (parts[0] === "w" && parts[1] && parts[2] && parts[2] in WORD) {
      const session = await loadSession(env, now);
      if (session.state !== parts[1]) return say(env, "Ese botón ya no aplica. Mira /ayuda.", MENU);
      return step(env, session, WORD[parts[2] as keyof typeof WORD]);
    }
    return say(env, "Ese botón ya no aplica.", MENU);
  }

  const session = await loadSession(env, now);
  if (session.state !== "idle") return step(env, session, raw);

  const code = parseOrderCode(raw);
  if (code) {
    const o = await findOrder(env, code);
    return o ? showOrder(env, o) : say(env, `No encuentro el equipo ${code}.`, MENU);
  }
  await say(env, "No entendí. Toca una opción o escribe el código de un equipo (ej. A-05).", MENU);
}

async function step(env: Env, session: { state: string; data: Data }, text: string) {
  const wizard = NEW_STEPS[session.state];
  if (wizard) {
    const r = wizard.accept(text, session.data, env);
    if ("error" in r) {
      await say(env, r.error);
      return sayMsg(env, wizard.ask(session.data, env));
    }
    return enter(env, r.next, { ...session.data, ...r.patch });
  }
  if (await handleActionStep(env, session.state, session.data, text)) return;
  await reset(env);
  await say(env, "Se me perdió el hilo. Empecemos de nuevo.", MENU);
}

/** Punto de entrada: lo llama el webhook por cada mensaje o botón de un chat autorizado. */
export async function handleTelegramUpdate(deps: BotDeps, msg: TelegramMessage, ctx: { tenantId: string }): Promise<void> {
  const env: Env = { ...deps, tenantId: ctx.tenantId, chatId: msg.chatId };
  if (msg.callbackId) {
    try {
      await deps.api.answerCallback(msg.callbackId);
    } catch (e) {
      deps.log?.(`No se pudo responder el botón: ${(e as Error).message}`);
    }
  }
  const now = (deps.now ?? (() => new Date()))();
  try {
    await dispatch(env, msg, now);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    // Regla de negocio que no se cumple (ej. orden ya cerrada): se le dice a Daniel y se deja limpio.
    await reset(env);
    await say(env, `⚠️ ${e.message}`, MENU);
  }
}
