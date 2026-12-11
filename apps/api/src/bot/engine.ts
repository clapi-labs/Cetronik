import { randomUUID } from "node:crypto";
import type { Order, Prisma, PrismaClient } from "@prisma/client";
import { canTransition, isAwaitingQuoteAnswer, isActive } from "../domain/orderStatus.js";
import { validateNeededBy } from "../domain/urgency.js";
import { DomainError } from "../errors.js";
import { money } from "../messages/templates.js";
import { isPressing, urgencyOf } from "../domain/urgency.js";
import { bogotaDay } from "../services/dashboard.js";
import { changeStatus, createOrder, setDeposit, setNeededBy, type Claim } from "../services/orders.js";
import { addPhoto, MAX_PHOTO_BYTES, orderOfAlbum } from "../services/photos.js";
import { answerQuote, sendQuote } from "../services/quotes.js";
import type { TelegramMessage } from "../webhooks/routes.js";
import { dayText, prettyPhone, STATUS_LABEL } from "./format.js";
import { findOrderCodes, instructionLines, parseInstruction, stripOrderCode, type Instruction } from "./intent.js";
import { cleanText, parseOrderCode } from "./parse.js";
import { looksLikeTemplate, parseTemplate, TEMPLATE, TEMPLATE_HELP, validateRecord, type ParsedRegistration } from "./template.js";
import type { TelegramApi } from "./telegram.js";

/**
 * Bot de Telegram de Daniel: SOLO registrar equipos y pasar las etapas (docs/ARCHITECTURE.md).
 * Sin listados y sin botones: Daniel escribe lo que pasó con un equipo, el bot le dice lo que va a hacer
 * y pide confirmación. Solo al confirmar se ejecuta y se programa el aviso al cliente (WhatsApp).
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

/** Una acción sin confirmar caduca: Daniel no debe aprobar sin querer algo que escribió hace horas. */
export const PENDING_TTL_MS = 30 * 60_000;
const CLOSED = ["DELIVERED", "RECYCLED"] as const;

const HELP = [
  "Hola Daniel. Aquí solo registras equipos y pasas sus etapas. Escribe lo que pasó con el equipo y yo te pido confirmación antes de hacer nada ni avisarle al cliente.",
  "",
  "Ejemplos (una línea por equipo; puedes mandar varias en un mensaje):",
  "• A-11 la cotización es de 190000",
  "• A-11 cotización mano de obra 120 mil repuestos 70 mil",
  "• A-11 el cliente aprobó  ·  A-11 el cliente rechazó",
  "• A-11 listo (reparado)  ·  A-11 entregado",
  "• A-11 devolver sin reparar, el repuesto no se consigue",
  "• A-11 abono 50 mil recibido  ·  A-11 abono 50 mil pendiente",
  "• A-11 lo necesita para el viernes  ·  A-11 quitar fecha límite",
  "",
  "📷 Foto del equipo: envíala con el código en el pie de foto (ej. A-11 pantalla rota) y queda guardada",
  "",
  "/nuevo · te mando la plantilla para registrar un equipo (o varios)",
  "/cancelar · descartar lo que esté esperando confirmación",
  "",
  "Para confirmar responde «sí»; para descartar, «no». Con varias cosas pendientes: «sí A-11» o «no A-11» para una sola.",
].join("\n");

/** Enviar nunca debe tumbar el procesamiento: la acción ya se hizo y un reintento la repetiría. */
async function say(env: Env, text: string, opts?: { html?: boolean }) {
  try {
    await env.api.send(env.chatId, text, opts);
  } catch (e) {
    env.log?.(`No se pudo enviar el mensaje de Telegram: ${(e as Error).message}`);
  }
}

const nowOf = (env: Env) => (env.now ?? (() => new Date()))();
const todayOf = (env: Env) => bogotaDay(nowOf(env));
const name = (o: { deviceType: string; brand: string | null }) => [o.deviceType, o.brand].filter(Boolean).join(" ");

// ---------------------------------------------------------------------------------------------
// Pendientes

type Payload = Record<string, unknown>;
interface PendingRow {
  id: string;
  batchId: string;
  position: number;
  code: string | null;
  kind: string;
  payload: Payload;
  createdAt: Date;
}

async function savePending(env: Env, rows: { code: string | null; kind: string; payload: Payload }[]) {
  const batchId = randomUUID();
  await env.prisma.botPending.createMany({
    data: rows.map((r, position) => ({ position, tenantId: env.tenantId, chatId: env.chatId, batchId, code: r.code, kind: r.kind, payload: r.payload as Prisma.InputJsonValue })),
  });
}

/** Registrar y cotizar duplican si se repiten: su pendiente se consume dentro de la misma transacción del cambio. */
const consumesPending = (r: PendingRow) => r.kind === "register" || r.kind === "quote";
class AlreadyTaken extends Error {}
const claimOf =
  (r: PendingRow): Claim =>
  async (tx) => {
    if ((await tx.botPending.deleteMany({ where: { id: r.id } })).count === 0) throw new AlreadyTaken();
  };

async function restorePending(env: Env, r: PendingRow) {
  await env.prisma.botPending.create({
    data: { id: r.id, tenantId: env.tenantId, chatId: env.chatId, batchId: r.batchId, position: r.position, code: r.code, kind: r.kind, payload: r.payload as Prisma.InputJsonValue, createdAt: r.createdAt },
  });
}

async function pendings(env: Env): Promise<PendingRow[]> {
  const cutoff = new Date(nowOf(env).getTime() - PENDING_TTL_MS);
  await env.prisma.botPending.deleteMany({ where: { tenantId: env.tenantId, chatId: env.chatId, createdAt: { lt: cutoff } } });
  const rows = await env.prisma.botPending.findMany({ where: { tenantId: env.tenantId, chatId: env.chatId }, orderBy: [{ createdAt: "desc" }, { position: "asc" }] });
  return rows.map((r) => ({ id: r.id, batchId: r.batchId, position: r.position, code: r.code, kind: r.kind, payload: r.payload as Payload, createdAt: r.createdAt }));
}

// ---------------------------------------------------------------------------------------------
// Equipos

type OrderRow = Order & { customer: { fullName: string; phone: string } };

async function findOrder(env: Env, code: string): Promise<OrderRow | null> {
  const where = { tenantId: env.tenantId, code };
  const active = await env.prisma.order.findFirst({ where: { ...where, status: { notIn: [...CLOSED] } }, include: { customer: true } });
  return active ?? env.prisma.order.findFirst({ where, orderBy: { receivedAt: "desc" }, include: { customer: true } });
}

async function paidOf(env: Env, orderId: string): Promise<number> {
  const r = await env.prisma.payment.aggregate({ where: { orderId }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}

const label = (o: OrderRow) => `${o.code} · ${name(o)} (${o.customer.fullName}, ${STATUS_LABEL[o.status]})`;
const cannot = (o: OrderRow, what: string) => `${o.code} está ${STATUS_LABEL[o.status]}: ${what}`;

/** Revisa que la acción tenga sentido en la etapa actual y devuelve lo que se le va a mostrar a Daniel. */
async function plan(env: Env, ins: Instruction): Promise<{ preview: string; payload: Payload } | { error: string }> {
  const o = await findOrder(env, ins.code);
  if (!o) return { error: `No encuentro el equipo ${ins.code}.` };
  if (!isActive(o.status)) return { error: `${ins.code} ya está cerrado (${STATUS_LABEL[o.status]}); no se puede cambiar.` };
  const s = o.status;
  const i = ins.intent;
  const notice = "El aviso al cliente queda programado.";

  switch (i.kind) {
    case "quote": {
      if (s !== "QUOTE_SENT" && !canTransition(s, "QUOTE_SENT")) return { error: cannot(o, "no se puede cotizar en esta etapa.") };
      const total = i.labor + i.parts;
      if (total <= 0) return { error: `${ins.code}: el total de la cotización debe ser mayor a cero.` };
      const split = i.parts || (i.labor !== total) ? ` (mano de obra ${money(i.labor)}, repuestos ${money(i.parts)})` : "";
      return {
        preview: `${label(o)}\n   → cotización de ${money(total)}${split}. Al cliente se le enviará solo el total para que apruebe o rechace.${s === "QUOTE_SENT" ? " Reemplaza la cotización anterior." : ""}`,
        payload: { labor: i.labor, parts: i.parts },
      };
    }
    case "approve":
    case "reject":
      if (!isAwaitingQuoteAnswer(s)) return { error: cannot(o, "no tiene una cotización esperando respuesta.") };
      return {
        preview: `${label(o)}\n   → el cliente ${i.kind === "approve" ? "aprobó la cotización: pasa a reparación (sin aviso al cliente)" : `rechazó la cotización: queda para devolver sin reparar. ${notice}`}.`,
        payload: {},
      };
    case "ready":
      if (!canTransition(s, "READY")) return { error: cannot(o, "solo un equipo en reparación puede quedar listo.") };
      return { preview: `${label(o)}\n   → reparado y listo para retirar. ${notice} Empiezan los recordatorios de retiro.`, payload: {} };
    case "deliver": {
      if (!canTransition(s, "DELIVERED")) return { error: cannot(o, "solo un equipo listo para retirar se puede entregar.") };
      const balance = Math.max(0, (o.finalPrice ?? 0) - (await paidOf(env, o.id)));
      return { preview: `${label(o)}\n   → entregado.${balance ? ` Saldo por cobrar: ${money(balance)}.` : ""} ${notice}`, payload: {} };
    }
    case "return":
      if (!canTransition(s, "RETURN_READY")) return { error: cannot(o, "no se puede devolver sin reparar en esta etapa.") };
      return { preview: `${label(o)}\n   → devolver sin reparar. Motivo: ${i.reason}. ${notice} Empiezan los recordatorios de retiro.`, payload: { reason: i.reason } };
    case "deposit": {
      const amount = i.amount ?? o.depositAmount;
      if (!amount) return { error: `${ins.code} no tiene abono registrado: dime el monto. Ej: ${ins.code} abono 50 mil recibido` };
      const paid = i.paid ?? o.depositPaid;
      return { preview: `${label(o)}\n   → abono de ${money(amount)}, ${paid ? "recibido" : "pendiente"} (sin aviso al cliente).`, payload: { amount, paid } };
    }
    case "needed": {
      if (i.day) {
        const bad = validateNeededBy(i.day, todayOf(env));
        if (bad) return { error: `${ins.code}: ${bad}` };
      }
      return { preview: `${label(o)}\n   → ${i.day ? `lo necesita para el ${dayText(i.day, todayOf(env))}` : "quitar la fecha límite"} (sin aviso al cliente).`, payload: { day: i.day } };
    }
  }
}

/** Ejecuta una acción ya confirmada con los mismos servicios del portal. Devuelve la línea de resultado. */
async function execute(env: Env, row: PendingRow): Promise<string> {
  if (row.kind === "register") return register(env, row.payload as unknown as ParsedRegistration, claimOf(row));
  const o = await findOrder(env, row.code!);
  if (!o) throw new DomainError(`No encuentro el equipo ${row.code}`);
  const p = row.payload;
  const code = o.code;
  switch (row.kind) {
    case "quote": {
      const q = await sendQuote(env.prisma, o.id, { laborCost: p.labor as number, partsCost: p.parts as number }, claimOf(row));
      return `✅ ${code}: cotización v${q.version} de ${money(q.total)} enviada. El aviso al cliente queda programado.`;
    }
    case "approve":
      await answerQuote(env.prisma, o.id, { kind: "APPROVE" });
      return `✅ ${code}: cotización aprobada; pasa a reparación.`;
    case "reject":
      await answerQuote(env.prisma, o.id, { kind: "REJECT" });
      return `✅ ${code}: cotización rechazada; queda listo para devolver. El aviso al cliente queda programado.`;
    case "ready":
      await changeStatus(env.prisma, o.id, "READY", { note: "Marcado como terminado por Telegram" });
      return `✅ ${code}: listo para retirar. El aviso al cliente queda programado.`;
    case "deliver": {
      const before = await paidOf(env, o.id);
      await changeStatus(env.prisma, o.id, "DELIVERED", { note: "Entregado, registrado por Telegram" });
      const charged = (await paidOf(env, o.id)) - before;
      return `✅ ${code}: entregado.${charged ? ` Saldo cobrado: ${money(charged)}.` : ""} El agradecimiento al cliente queda programado.`;
    }
    case "return":
      await changeStatus(env.prisma, o.id, "RETURN_READY", { note: "Devolución sin reparar, registrada por Telegram", returnReason: p.reason as string });
      return `✅ ${code}: devolución sin reparar registrada. El aviso al cliente queda programado.`;
    case "deposit":
      await setDeposit(env.prisma, o.id, { amount: p.amount as number, paid: p.paid as boolean });
      return `✅ ${code}: abono de ${money(p.amount as number)} ${p.paid ? "recibido" : "pendiente"}.`;
    case "needed":
      await setNeededBy(env.prisma, o.id, (p.day as string | null) ?? null);
      return `✅ ${code}: ${p.day ? `fecha límite ${dayText(p.day as string, todayOf(env))}` : "se quitó la fecha límite"}.`;
    default:
      throw new DomainError("Acción desconocida");
  }
}

async function register(env: Env, r: ParsedRegistration, claim: Claim): Promise<string> {
  const order = await createOrder(env.prisma, {
    tenantId: env.tenantId,
    customer: { fullName: r.name, phone: r.phone },
    device: { type: r.type, brand: r.brand, model: r.model, fault: r.fault, accessories: r.accessories },
    deliveredBy: r.byName ? { name: r.byName, phone: r.byPhone } : undefined,
    deposit: r.depositAmount ? { amount: r.depositAmount, paid: r.depositPaid === true } : undefined,
    neededBy: r.neededBy ?? null,
    ...(r.consent === true ? { consent: { channel: "VERBAL_LOCAL" as const } } : {}),
  }, claim);
  const today = todayOf(env);
  const urgent = r.neededBy && isPressing(urgencyOf(r.neededBy, "RECEIVED", today)) ? `
⏰ Urgente: lo necesita ${dayText(r.neededBy, today)}. Te lo recuerdo en el resumen de cada mañana.` : "";
  return `✅ Equipo registrado: ${order.code} · ${name(order)} (${r.name}). Escribe ${order.code} en la cinta del equipo. El aviso con el código al cliente queda programado.${urgent}`;
}

// ---------------------------------------------------------------------------------------------
// Mensajes de Daniel

const CONFIRM_FOOTER = "Responde SÍ para confirmar o NO para descartar. (Con varias cosas pendientes: «sí A-11» o «no A-11» para una sola.)";

async function handleInstructions(env: Env, text: string) {
  const previews: string[] = [];
  const errors: string[] = [];
  const rows: { code: string | null; kind: string; payload: Payload }[] = [];
  const today = todayOf(env);
  for (const line of instructionLines(text)) {
    const parsed = parseInstruction(line, today);
    if ("error" in parsed) {
      errors.push(`⚠️ «${line.slice(0, 60)}»: ${parsed.error}`);
      continue;
    }
    for (const ins of parsed.instructions) {
      const p = await plan(env, ins);
      if ("error" in p) errors.push(`⚠️ ${p.error}`);
      else {
        previews.push(`${previews.length + 1}) ${p.preview}`);
        rows.push({ code: ins.code, kind: ins.intent.kind, payload: p.payload });
      }
    }
  }
  const parts: string[] = [];
  if (previews.length) {
    await savePending(env, rows);
    parts.push("Entendí esto (nada cambia hasta que confirmes):", "", ...previews);
  }
  if (errors.length) parts.push(...(previews.length ? [""] : []), ...errors);
  if (previews.length) parts.push("", CONFIRM_FOOTER);
  else parts.push("", "Mira /ayuda para ver ejemplos.");
  await say(env, parts.join("\n"));
}

function registrationSummary(r: ParsedRegistration, today: string): string {
  const lines = [`Registrar equipo de ${r.name} · ${prettyPhone(r.phone)}`, `   ${[r.type, r.brand, r.model].filter(Boolean).join(" ")} · falla: ${r.fault}`];
  if (r.accessories) lines.push(`   Accesorios: ${r.accessories}`);
  if (r.byName) lines.push(`   Lo trae: ${r.byName}${r.byPhone ? ` · ${prettyPhone(r.byPhone)}` : ""}`);
  if (r.depositAmount) lines.push(`   Abono: ${money(r.depositAmount)} · ${r.depositPaid ? "recibido" : "pendiente"}`);
  if (r.neededBy) lines.push(`   Lo necesita: ${dayText(r.neededBy, today)}`);
  lines.push("   Al cliente se le enviará la confirmación con el código.");
  return lines.join("\n");
}

async function handleTemplate(env: Env, text: string) {
  const { records, unknown } = parseTemplate(text);
  const today = todayOf(env);
  const previews: string[] = [];
  const errors: string[] = [];
  const rows: { code: string | null; kind: string; payload: Payload }[] = [];
  if (unknown.length) errors.push(`⚠️ No reconozco: ${unknown.map((u) => `«${u}»`).join(", ")}. Usa la plantilla de /nuevo tal cual.`);

  for (const [i, raw] of records.entries()) {
    const tag = `Registro ${i + 1}${raw.name ? ` (${raw.name.slice(0, 40)})` : ""}`;
    const { value, errors: problems } = validateRecord(raw, today);
    if (!value) {
      errors.push(`⚠️ ${tag}:\n${problems.map((p) => `   - ${p}`).join("\n")}`);
      continue;
    }
    if (value.consent === false) {
      errors.push(`⚠️ ${tag}: sin la autorización de datos (Ley 1581) no se puede registrar. Léele el aviso de privacidad al cliente.`);
      continue;
    }
    if (value.consent === null) {
      const known = await env.prisma.customer.findFirst({
        where: { tenantId: env.tenantId, phone: value.phone, fullName: value.name, consentAt: { not: null }, anonymizedAt: null },
        select: { id: true },
      });
      if (!known) {
        errors.push(`⚠️ ${tag}:\n   - Autorizó datos: falta. Léele el aviso de privacidad al cliente y escribe «sí».`);
        continue;
      }
    }
    previews.push(`${previews.length + 1}) ${registrationSummary(value, today)}`);
    rows.push({ code: null, kind: "register", payload: value as unknown as Payload });
  }
  if (!records.length) errors.push("⚠️ No encontré datos. Empieza cada equipo con «Nombre:».");

  const parts: string[] = [];
  if (previews.length) {
    await savePending(env, rows);
    parts.push("Entendí esto (nada se registra hasta que confirmes):", "", ...previews);
  }
  if (errors.length) parts.push(...(previews.length ? [""] : []), ...errors);
  if (previews.length) parts.push("", CONFIRM_FOOTER);
  else parts.push("", "Corrige y vuelve a enviar (puedes reenviar solo lo que falló).");
  await say(env, parts.join("\n"));
}

const YES_WORDS = ["si", "s", "yes", "confirmo", "confirmar", "confirmado", "dale", "correcto", "ok", "claro"];
const NO_WORDS = ["no", "n", "nop", "cancelar", "cancela", "descartar"];

/** «sí» / «no» con código opcional ("sí A-11"). null si el mensaje no es una confirmación. */
function parseConfirmation(text: string): { yes: boolean; code: string | null } | null {
  const clean = text.trim().replace(/[.!¡]+/g, "");
  // eslint-disable-next-line security/detect-unsafe-regex -- el texto del webhook está limitado a 4096 caracteres
  const m = /^(\S+)(?:\s+(.+))?$/.exec(clean);
  if (!m) return null;
  const word = m[1]!.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const yes = YES_WORDS.includes(word) ? true : NO_WORDS.includes(word) ? false : null;
  if (yes === null) return null;
  if (!m[2]) return { yes, code: null };
  const code = parseOrderCode(m[2].replace(/^(el|la|equipo)\s+/i, ""));
  return code ? { yes, code } : null;
}

async function handleConfirmation(env: Env, c: { yes: boolean; code: string | null }) {
  const all = await pendings(env);
  if (!all.length) return say(env, "No tengo nada pendiente por confirmar.");
  // Sin código: el último mensaje (todas sus acciones juntas). Con código: la acción más reciente de ese equipo.
  const chosen = c.code ? all.filter((r) => r.code === c.code).slice(0, 1) : all.filter((r) => r.batchId === all[0]!.batchId);
  if (!chosen.length) return say(env, `No tengo nada pendiente de ${c.code}.`);

  if (!c.yes) {
    await env.prisma.botPending.deleteMany({ where: { id: { in: chosen.map((r) => r.id) } } });
    return say(env, `Listo, descarté ${chosen.length === 1 ? "esa acción" : `esas ${chosen.length} acciones`}. No cambió nada.`);
  }
  const lines: string[] = [];
  for (const row of [...chosen].sort((a, b) => a.position - b.position)) {
    const atomic = consumesPending(row);
    // Lo demás se puede repetir sin daño: se retira antes, así dos «sí» seguidos la corren una sola vez.
    if (!atomic && (await env.prisma.botPending.deleteMany({ where: { id: row.id } })).count === 0) continue;
    try {
      lines.push(await execute(env, row));
    } catch (e) {
      if (e instanceof AlreadyTaken) continue;
      if (!(e instanceof DomainError)) {
        // Fallo del sistema (base caída, red): la acción vuelve a quedar pendiente y las que siguen no se tocan.
        env.log?.(`No se pudo ejecutar una acción confirmada: ${(e as Error).message}`);
        // Si consume su propio pendiente, este sigue ahí salvo que el cambio sí haya quedado guardado.
        if (!atomic) await restorePending(env, row);
        lines.push(`⚠️ ${row.code ?? "Registro"}: no pude completarlo por un problema del sistema. Revisa en el portal y, si no quedó, vuelve a responder SÍ en un momento.`);
        break;
      }
      // Rechazada por una regla del negocio: no queda pendiente.
      if (atomic) await env.prisma.botPending.deleteMany({ where: { id: row.id } });
      lines.push(`⚠️ ${row.code ?? "Registro"}: ${e.message}`);
    }
  }
  if (lines.length) await say(env, lines.join("\n"));
}

/** Foto con el código del equipo en el pie: se guarda de una vez (es solo agregar; se borra desde el portal). */
async function handlePhoto(env: Env, msg: TelegramMessage) {
  const caption = msg.caption ?? "";
  const codes = findOrderCodes(caption);
  // Foto de un álbum sin pie de foto: va al mismo equipo que la primera del álbum.
  const albumOrderId = !codes.length && msg.mediaGroupId ? await orderOfAlbum(env.prisma, env.tenantId, msg.mediaGroupId) : null;
  if (albumOrderId) {
    const o = await env.prisma.order.findFirstOrThrow({ where: { id: albumOrderId, tenantId: env.tenantId }, include: { customer: true } });
    return savePhoto(env, msg, o, "");
  }
  if (!codes.length) return say(env, "Recibí la foto, pero no sé de qué equipo es. Envíala de nuevo con el código en el pie de foto. Ej: A-11");
  if (codes.length > 1) return say(env, `Veo varios códigos (${codes.join(", ")}). Envía la foto con un solo código en el pie.`);
  const code = codes[0]!;
  const o = await findOrder(env, code);
  if (!o) return say(env, `No encuentro el equipo ${code}.`);
  return savePhoto(env, msg, o, caption);
}

async function savePhoto(env: Env, msg: TelegramMessage, o: OrderRow, caption: string) {
  if (msg.photo!.size !== null && msg.photo!.size > MAX_PHOTO_BYTES) return say(env, "La foto pesa demasiado (máximo 5 MB). Envíala comprimida, como foto y no como archivo.");

  let bytes: Buffer;
  try {
    bytes = await env.api.downloadFile(msg.photo!.fileId, MAX_PHOTO_BYTES);
  } catch (e) {
    env.log?.(`No se pudo descargar la foto de Telegram: ${(e as Error).message}`);
    return say(env, "No pude descargar la foto. Envíala de nuevo.");
  }
  const note = cleanText(stripOrderCode(caption, o.code), 200);
  const { duplicate, total } = await addPhoto(env.prisma, env.tenantId, o.id, { bytes, source: "TELEGRAM", caption: note || null, groupId: msg.mediaGroupId ?? null });
  return say(env, duplicate ? `Esa foto ya estaba guardada en ${o.code}. (${total} ${total === 1 ? "foto" : "fotos"})` : `📷 Foto guardada en ${o.code} · ${name(o)} (${total} ${total === 1 ? "foto" : "fotos"}).`);
}

/** Punto de entrada: lo llama el webhook por cada mensaje de un chat autorizado. */
export async function handleTelegramUpdate(deps: BotDeps, msg: TelegramMessage, ctx: { tenantId: string }): Promise<void> {
  const env: Env = { ...deps, tenantId: ctx.tenantId, chatId: msg.chatId };
  const text = (msg.text ?? "").trim();
  if (!text && !msg.photo) return; // el bot no usa botones: solo texto y fotos
  try {
    if (msg.photo) return await handlePhoto(env, msg);
    // eslint-disable-next-line security/detect-unsafe-regex -- el texto del webhook está limitado a 4096 caracteres
    const cmd = /^\/([a-záéíóúñ_]+)(?:@\w+)?\s*(.*)$/i.exec(text);
    if (cmd) {
      switch (cmd[1]!.toLowerCase()) {
        case "start":
        case "ayuda":
        case "help":
          return await say(env, HELP);
        case "nuevo":
        case "registrar":
          await say(env, TEMPLATE_HELP);
          return await say(env, `<pre>${TEMPLATE}</pre>`, { html: true });
        case "cancelar": {
          const n = (await pendings(env)).length;
          await env.prisma.botPending.deleteMany({ where: { tenantId: env.tenantId, chatId: env.chatId } });
          return await say(env, n ? "Listo, descarté lo que estaba esperando confirmación." : "No había nada pendiente.");
        }
        default:
          return await say(env, "No conozco ese comando. Mira /ayuda.");
      }
    }
    const confirmation = parseConfirmation(text);
    if (confirmation) return await handleConfirmation(env, confirmation);
    if (looksLikeTemplate(text)) return await handleTemplate(env, text);
    return await handleInstructions(env, text);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    await say(env, `⚠️ ${e.message}`);
  }
}
