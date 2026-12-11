import { cleanText, parseDay, parseMoney, parseOrderCode, readPaid } from "./parse.js";

/**
 * Lo que Daniel escribe, en lenguaje natural: "para el equipo A-11 la cotización es de 190000",
 * "A-12 listo", "A-13 abono 50 mil recibido". Una instrucción por línea; cada línea trae un código de equipo.
 */

export type Intent =
  | { kind: "quote"; labor: number; parts: number }
  | { kind: "approve" }
  | { kind: "reject" }
  | { kind: "ready" }
  | { kind: "deliver" }
  | { kind: "return"; reason: string }
  | { kind: "deposit"; amount?: number; paid?: boolean }
  | { kind: "needed"; day: string | null };

export interface Instruction {
  code: string;
  intent: Intent;
}
export type LineResult = { instructions: Instruction[] } | { error: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

// eslint-disable-next-line security/detect-unsafe-regex -- el texto se recorta a 400 caracteres antes de usarla
const CODE_RE = /\b([a-z])(?:\s?-\s?)?(\d{1,2})\b/gi;
// eslint-disable-next-line security/detect-unsafe-regex -- el texto se recorta a 400 caracteres antes de usarla
const AMOUNT_RE = /\$?\s*\d(?:[\d.,]*\d)?\s*(?:mil\b|k\b|millon(?:es)?\b)?/gi;

/** Montos que aparecen en el texto, en orden. */
function amounts(text: string): number[] {
  const out: number[] = [];
  for (const m of text.match(AMOUNT_RE) ?? []) {
    const v = parseMoney(m);
    if (v) out.push(v);
  }
  return out;
}

/**
 * Cotización desglosada: "mano de obra 90 mil, repuestos 20 mil" o "90 mil de mano de obra y 20 mil de repuestos".
 * Cada monto va con una etiqueta vecina; solo se acepta si hay una única forma de repartirlos (si no, se pregunta).
 * undefined si el texto no nombra ni mano de obra ni repuestos.
 */
function breakdown(text: string): { labor: number; parts: number } | null | undefined {
  const tokens: { at: number; label?: "labor" | "parts"; value?: number }[] = [];
  for (const m of text.matchAll(/mano de obra|repuestos?/g)) tokens.push({ at: m.index, label: m[0].startsWith("mano") ? "labor" : "parts" });
  if (!tokens.length) return undefined;
  for (const m of text.matchAll(AMOUNT_RE)) {
    const value = parseMoney(m[0]);
    if (value) tokens.push({ at: m.index, value });
  }
  // "repuestos sin", "sin repuestos", "mano de obra 0": ese valor es cero.
  for (const m of text.matchAll(/\b(?:sin|nada|ninguno|ninguna)\b|(?<![\d.,])0(?![\d.,])/g)) tokens.push({ at: m.index, value: 0 });
  tokens.sort((a, b) => a.at - b.at);

  const labels = tokens.flatMap((t, i) => (t.label ? [i] : []));
  const names = new Set(labels.map((i) => tokens[i]!.label));
  if (names.size !== labels.length || tokens.length !== labels.length * 2) return null;
  const options: number[][] = [];
  const assign = (chosen: number[]) => {
    if (chosen.length === labels.length) return void options.push(chosen);
    const at = labels[chosen.length]!;
    for (const i of [at - 1, at + 1]) if (tokens[i]?.value !== undefined && !chosen.includes(i)) assign([...chosen, i]);
  };
  assign([]);
  if (options.length !== 1) return null;
  const out = { labor: 0, parts: 0 };
  labels.forEach((at, n) => (out[tokens[at]!.label!] = tokens[options[0]![n]!]!.value!));
  return out;
}

/** Códigos de equipo que aparecen en un texto ("A-11", "a11"), sin repetir. */
export function findOrderCodes(text: string): string[] {
  const codes: string[] = [];
  for (const m of cleanText(text, 400).matchAll(CODE_RE)) {
    const c = parseOrderCode(`${m[1]}-${m[2]}`);
    if (c && !codes.includes(c)) codes.push(c);
  }
  return codes;
}

/** El texto sin las menciones de ese equipo (para guardar el pie de una foto sin su propio código). */
export function stripOrderCode(text: string, code: string): string {
  return text.replace(CODE_RE, (m: string, letter: string, digits: string) => (parseOrderCode(`${letter}-${digits}`) === code ? " " : m));
}

/**
 * ¿La acción está negada? "no está listo", "aún no se ha entregado", "falta terminarlo". Solo cuentan palabras
 * auxiliares entre la negación y el verbo: "listo, no cobrar todavía" no niega que esté listo.
 */
const negated = (text: string, verbs: string) =>
  // eslint-disable-next-line security/detect-non-literal-regexp -- los verbos son constantes de este archivo
  new RegExp(`\\b(no|sin|falta|faltan)\\b(?: (?:esta|estan|quedo|quedaron|se|ha|han|he|hemos|lo|la|los|las|le|fue|sido|por|podido|alcanzo a))* (?:${verbs})`).test(text);
const NOT_YET: LineResult = { error: "Entiendo que eso todavía no ha pasado, así que no cambio nada. Escríbeme cuando pase. Ej: A-11 listo" };

/** Entiende una línea. Puede traer varios códigos si la acción no lleva datos ("A-11 y A-12 listos"). */
export function parseInstruction(line: string, today: string): LineResult {
  const original = cleanText(line, 400);
  const codes: string[] = [];
  for (const m of original.matchAll(CODE_RE)) {
    const c = parseOrderCode(`${m[1]}-${m[2]}`);
    if (c && !codes.includes(c)) codes.push(c);
  }
  if (!codes.length) return { error: "No encontré el código del equipo (ej. A-11)." };
  const text = norm(original.replace(CODE_RE, " ")).replace(/\s+/g, " ").trim();

  const withData = (intent: Intent): LineResult =>
    codes.length > 1 ? { error: `Esa acción va de a un equipo por línea (veo ${codes.join(", ")}).` } : { instructions: [{ code: codes[0]!, intent }] };
  const plain = (intent: Intent): LineResult => ({ instructions: codes.map((code) => ({ code, intent })) });

  // "todavía no aprobó" no es un rechazo: el cliente aún no ha respondido.
  if (/\b(aun|todavia)\b/.test(text) && negated(text, "aprob|acept")) return NOT_YET;
  if (/\b(rechaz\w*|no acept\w*|no quiso|no aprob\w*|no la quiere)\b/.test(text)) return plain({ kind: "reject" });
  if (negated(text, "aprob|acept")) return NOT_YET;
  if (/\b(aprob\w*|acept\w*|dio el visto|dijo que si)\b/.test(text)) return plain({ kind: "approve" });

  if (/cotiz|precio|valor|costo/.test(text) && !/abono/.test(text)) {
    const split = breakdown(text);
    if (split === null) return { error: "No entendí el monto de cada cosa. Ej: A-11 cotización mano de obra 90 mil repuestos 20 mil" };
    if (split) return withData({ kind: "quote", ...split });
    const list = amounts(text);
    if (list.length !== 1) {
      return { error: list.length ? "Veo varios montos. Dime el total, o «mano de obra X repuestos Y»." : "¿De cuánto es la cotización? Ej: A-11 cotización 190000" };
    }
    return withData({ kind: "quote", labor: list[0]!, parts: 0 });
  }

  if (/\b(devol\w*|sin reparar|sin arreglo|no tiene arreglo|no se pudo)\b/.test(text)) {
    const reason = cleanText(text.replace(/\b(devolver|devolucion|devolverlo|devolverla|sin reparar|el|la|lo|para|equipo)\b/g, " "), 200);
    if (reason.length < 3) return { error: "Dime el motivo de la devolución. Ej: A-11 devolver sin reparar, el repuesto no se consigue" };
    return withData({ kind: "return", reason: cleanText(original.replace(CODE_RE, " ").replace(/\b(devolver|devolución|devolucion|devolverlo|devolverla|sin reparar)\b[,:]?/gi, " "), 200) });
  }

  if (/\babono\b/.test(text)) {
    const paid = readPaid(text);
    const list = amounts(text);
    if (list.length > 1) return { error: "Veo varios montos en el abono. Escribe uno solo. Ej: A-11 abono 50 mil recibido" };
    if (list.length === 0 && paid === undefined) return { error: "¿De cuánto es el abono? Ej: A-11 abono 50 mil recibido" };
    if (list.length === 1 && paid === undefined) return { error: "¿El abono ya está «recibido» o «pendiente»? Ej: A-11 abono 50 mil recibido" };
    return withData({ kind: "deposit", amount: list[0], paid });
  }

  if (/\b(fecha|necesita|urgente|urgencia|plazo)\b/.test(text)) {
    if (/\b(quitar|sin fecha|no es urgente|ya no)\b/.test(text)) return withData({ kind: "needed", day: null });
    const rest = text.replace(/\b(fecha|limite|lo necesita|necesita|urgente|urgencia|plazo|es|para|el|la|del|de|equipo|cliente|antes)\b/g, " ").replace(/\s+/g, " ").trim();
    const day = parseDay(rest, today);
    return day ? withData({ kind: "needed", day }) : { error: "No entendí la fecha. Ej: A-11 lo necesita para el viernes (hoy, mañana, 25/12)" };
  }

  if (negated(text, "listo|lista|listos|listas|termin|reparad|arreglad|entreg|recog|retir")) return NOT_YET;
  const ready = /\b(listo|lista|listos|listas|termin\w*|reparad\w*|arreglad\w*)\b/.test(text);
  const deliver = /\b(entregad\w*|entregu\w*|se entrego|recogi\w*|retiro|retiraron)\b/.test(text);
  if (ready && deliver) return { error: "¿Quedó listo o ya se entregó? Escríbelo en mensajes separados." };
  if (ready) return plain({ kind: "ready" });
  if (deliver) return plain({ kind: "deliver" });
  return { error: "No entendí qué pasó con el equipo. Mira /ayuda para ver ejemplos." };
}

/** Separa el mensaje en líneas con instrucciones (máximo 10). */
export function instructionLines(text: string): string[] {
  return text
    .slice(0, 4096)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);
}

