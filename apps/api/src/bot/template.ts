import { normalizeColombianMobile } from "../domain/phone.js";
import { validateNeededBy } from "../domain/urgency.js";
import { cleanText, isSkip, parseDay, parseMoney, parseYesNo, readPaid, splitNameAndPhone } from "./parse.js";

/**
 * Registro de un equipo en UN solo mensaje (plantilla). Sin estado: cada mensaje se basta solo, así Daniel
 * puede atender varios equipos a la vez y pegar varios registros juntos.
 */

/** Lo que el bot le manda a Daniel para copiar, llenar y enviar. */
export const TEMPLATE = ["Nombre:", "Celular:", "Equipo:", "Marca:", "Modelo:", "Falla:", "Accesorios:", "Lo trae:", "Abono:", "Para cuándo:", "Autorizó datos:"].join("\n");

export const TEMPLATE_HELP = [
  "Copia la plantilla, llénala y envíala en un solo mensaje.",
  "",
  "Obligatorio: Nombre (nombre y apellido), Celular, Equipo, Falla y Autorizó datos (sí, después de leerle al cliente el aviso de privacidad). Lo demás déjalo vacío.",
  "• Lo trae: solo si lo trae otra persona (nombre y celular).",
  "• Abono: monto y si ya lo recibiste. Ej: 50 mil recibido · 30.000 pendiente",
  "• Para cuándo: hoy, mañana, viernes, 25/12",
  "",
  "Puedes pegar varios equipos en un mismo mensaje, uno debajo de otro (cada uno empieza con «Nombre:»).",
].join("\n");

type Field = "name" | "phone" | "type" | "brand" | "model" | "fault" | "accessories" | "by" | "deposit" | "needed" | "consent";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const KEYS: Record<string, Field> = {
  nombre: "name",
  cliente: "name",
  celular: "phone",
  telefono: "phone",
  cel: "phone",
  whatsapp: "phone",
  equipo: "type",
  tipo: "type",
  aparato: "type",
  marca: "brand",
  modelo: "model",
  falla: "fault",
  problema: "fault",
  dano: "fault",
  accesorios: "accessories",
  "lo trae": "by",
  trae: "by",
  "quien lo trae": "by",
  entrega: "by",
  trajo: "by",
  abono: "deposit",
  "para cuando": "needed",
  para: "needed",
  fecha: "needed",
  urgencia: "needed",
  "lo necesita": "needed",
  necesita: "needed",
  "autorizo datos": "consent",
  autorizo: "consent",
  autorizacion: "consent",
  datos: "consent",
  privacidad: "consent",
};

export type RawRecord = Partial<Record<Field, string>>;

/** ¿Parece una plantilla? (tiene «Nombre:» al inicio de una línea). */
export const looksLikeTemplate = (text: string): boolean => /^\s*(nombre|cliente)\s*:/im.test(text.slice(0, 4096));

/**
 * Separa el mensaje en registros (cada «Nombre:» abre uno nuevo) y lee «Clave: valor».
 * Una línea sin «:» continúa el valor anterior (texto que Telegram partió). Claves desconocidas se devuelven aparte.
 */
export function parseTemplate(text: string): { records: RawRecord[]; unknown: string[] } {
  const records: RawRecord[] = [];
  const unknown: string[] = [];
  let current: RawRecord | null = null;
  let last: Field | null = null;
  for (const line of text.slice(0, 4096).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^[-—_=*]{3,}$/.test(trimmed)) {
      last = null;
      continue;
    }
    const idx = trimmed.indexOf(":");
    const key = idx > 0 && idx <= 30 ? KEYS[norm(trimmed.slice(0, idx))] : undefined;
    if (idx > 0 && idx <= 30 && !key && /^[\p{L} ]+$/u.test(trimmed.slice(0, idx))) {
      unknown.push(cleanText(trimmed.slice(0, idx), 30));
      last = null;
      continue;
    }
    if (key) {
      if (key === "name" && current && current.name !== undefined) current = null;
      if (!current) {
        current = {};
        records.push(current);
      }
      current[key] = trimmed.slice(idx + 1).trim();
      last = key;
    } else if (current && last) {
      current[last] = `${current[last] ?? ""} ${trimmed}`.trim();
    }
  }
  return { records: records.slice(0, 10), unknown: [...new Set(unknown)] };
}

export interface ParsedRegistration {
  name: string;
  phone: string;
  type: string;
  brand?: string;
  model?: string;
  fault: string;
  accessories?: string;
  byName?: string;
  byPhone?: string;
  depositAmount?: number;
  depositPaid?: boolean;
  neededBy?: string;
  /** true = autorizó; false = dijo que no; null = no lo dijo (vale solo si el cliente ya había autorizado). */
  consent: boolean | null;
}

const blank = (v: string | undefined) => v === undefined || v.trim() === "" || isSkip(v);

/** Valida un registro y devuelve TODOS los problemas juntos, para corregirlos de una vez. */
export function validateRecord(raw: RawRecord, today: string): { value?: ParsedRegistration; errors: string[] } {
  const errors: string[] = [];
  const name = cleanText(raw.name ?? "", 120);
  if (name.split(" ").length < 2 || /\d/.test(name)) errors.push("Nombre: escribe nombre y apellido, sin números");
  const phone = normalizeColombianMobile(raw.phone ?? "");
  if (!phone) errors.push("Celular: deben ser 10 dígitos y empezar por 3");
  const type = cleanText(raw.type ?? "", 60);
  if (type.length < 2) errors.push("Equipo: falta qué equipo es");
  const fault = cleanText(raw.fault ?? "", 300);
  if (fault.length < 2) errors.push("Falla: falta la falla que reporta el cliente");

  let byName: string | undefined;
  let byPhone: string | undefined;
  if (!blank(raw.by) && !/^(el )?mismo( cliente)?$/i.test(norm(raw.by ?? ""))) {
    const s = splitNameAndPhone(raw.by ?? "");
    if (s.name.length < 2) errors.push("Lo trae: escribe el nombre de quien lo trae");
    else byName = s.name;
    if (s.phone) byPhone = normalizeColombianMobile(s.phone) ?? undefined;
  }

  let depositAmount: number | undefined;
  let depositPaid: boolean | undefined;
  if (!blank(raw.deposit)) {
    const text = norm(raw.deposit ?? "");
    const paid = readPaid(text);
    // Lo que queda al quitar las palabras sobre el pago es el monto.
    const words = /\b(recib\w*|pag\w*|cobr\w*|pend\w*|despues|falta|no|sin|aun|todavia|ya|se|ha|han|lo|la|le|me|he|el|de|por|esta|fue)\b/g;
    const amount = parseMoney((raw.deposit ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(words, " "));
    if (!amount) errors.push("Abono: no entendí el monto (ej. 50 mil recibido)");
    else if (paid === undefined) errors.push("Abono: di si está «recibido» o «pendiente» (ej. 50 mil recibido)");
    else {
      depositAmount = amount;
      depositPaid = paid;
    }
  }

  let neededBy: string | undefined;
  if (!blank(raw.needed)) {
    const day = parseDay(raw.needed ?? "", today);
    const bad = day ? validateNeededBy(day, today) : "No entendí la fecha (hoy, mañana, viernes, 25/12)";
    if (bad) errors.push(`Para cuándo: ${bad}`);
    else neededBy = day ?? undefined;
  }

  const consent = blank(raw.consent) && raw.consent !== undefined && isSkip(raw.consent) ? false : raw.consent === undefined || raw.consent.trim() === "" ? null : parseYesNo(raw.consent);
  if (consent === undefined || (raw.consent && consent === null && raw.consent.trim() !== "")) errors.push("Autorizó datos: responde sí o no");

  if (errors.length) return { errors };
  return {
    errors,
    value: {
      name,
      phone: phone!,
      type,
      brand: blank(raw.brand) ? undefined : cleanText(raw.brand ?? "", 60),
      model: blank(raw.model) ? undefined : cleanText(raw.model ?? "", 60),
      fault,
      accessories: blank(raw.accessories) ? undefined : cleanText(raw.accessories ?? "", 200),
      byName,
      byPhone,
      depositAmount,
      depositPaid,
      neededBy,
      consent: consent,
    },
  };
}
