/** Lectura de lo que Daniel escribe en el bot: montos, días, códigos y respuestas cortas. Todo puro y sin base de datos. */

/** Normaliza y recorta: ningún lector de aquí procesa más de 200 caracteres (las expresiones quedan acotadas). */
const norm = (s: string) =>
  s
    .slice(0, 200)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Monto entero en COP: "150000", "150.000", "$150.000", "150 mil", "150k", "1,5 millones". Null si no se entiende o no es positivo. */
export function parseMoney(input: string): number | null {
  let t = norm(input).replace(/\$|cop|pesos?/g, "").trim();
  let mult = 1;
  const m = /^(.*?)\s*(mil|k|millon(?:es)?|m)$/.exec(t);
  if (m) {
    mult = m[2] === "mil" || m[2] === "k" ? 1_000 : 1_000_000;
    t = m[1]!.trim();
  }
  if (!t) return null;
  let value: number;
  // eslint-disable-next-line security/detect-unsafe-regex -- entrada acotada por norm()
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) value = Number(t.replace(/[.,]/g, ""));
  else if (/^\d+$/.test(t)) value = Number(t);
  else if (mult > 1 && /^\d+[.,]\d{1,2}$/.test(t)) value = Number(t.replace(",", "."));
  else return null;
  const total = Math.round(value * mult);
  return Number.isSafeInteger(total) && total > 0 && total <= 1_000_000_000 ? total : null;
}

/**
 * ¿El abono ya se recibió? Recibe el texto en minúsculas y sin tildes. "no ha pagado" o "pendiente de pago" es
 * pendiente, aunque traiga la palabra "pago". undefined si no lo dice o se contradice (se pregunta).
 */
export function readPaid(raw: string): boolean | undefined {
  // Lo que se diga del saldo ("falta el resto") no habla del abono.
  const text = raw.replace(/\b(falta|pendiente|despues) (el |lo )?(resto|saldo|demas)\b/g, " ");
  if (/\b(no|sin|falta|pendiente)\b(?: (?:de|por|el|se|ha|han|lo|la|le|me|he|esta|fue))* (recib\w*|pag\w*|cobr\w*|dado|dio)\b|\bpago pendiente\b/.test(text)) return false;
  const paid = /\b(recibid\w*|pagad\w*|pago|cobrad\w*|ya lo dio)\b/.test(text);
  const pending = /\b(pendiente|falta|despues|no ha)\b/.test(text);
  return paid === pending ? undefined : paid;
}

/** Sí / no. Null si no es ninguna de las dos. */
export function parseYesNo(input: string): boolean | null {
  const t = norm(input).replace(/[.!¡]/g, "");
  if (["si", "s", "yes", "y", "claro", "ok", "dale", "listo", "correcto", "confirmo", "confirmar"].includes(t)) return true;
  if (["no", "n", "nop", "cancelar"].includes(t)) return false;
  return null;
}

/** Respuesta que significa «no aplica» en un dato opcional. */
export function isSkip(input: string): boolean {
  return ["-", "omitir", "ninguno", "ninguna", "n/a", "na", "nada", "sin", "no", "no tiene", "saltar"].includes(norm(input));
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/**
 * Fecha límite a partir de lo que escribe Daniel, en el día calendario de Colombia (`today` = AAAA-MM-DD).
 * Entiende: hoy, mañana, pasado mañana, lunes…domingo (el próximo; si es hoy, hoy), "en 3 días",
 * 25/12, 25/12/2026 y AAAA-MM-DD. Devuelve AAAA-MM-DD o null; la validez final la comprueba el servicio.
 */
export function parseDay(input: string, today: string): string | null {
  // eslint-disable-next-line security/detect-unsafe-regex -- entrada acotada por norm()
  const t = norm(input).replace(/^(?:(?:para|antes|del?|el)\s+)+/, "");
  if (t === "hoy") return today;
  if (t === "manana") return addDays(today, 1);
  if (t === "pasado manana") return addDays(today, 2);
  const wd = WEEKDAYS.indexOf(t);
  if (wd >= 0) {
    const current = new Date(`${today}T00:00:00Z`).getUTCDay();
    return addDays(today, (wd - current + 7) % 7);
  }
  const inDays = /^en (\d{1,3}) dias?$/.exec(t);
  if (inDays) return addDays(today, Number(inDays[1]));
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  // eslint-disable-next-line security/detect-unsafe-regex -- entrada acotada por norm()
  const dm = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/.exec(t);
  if (dm) {
    const day = Number(dm[1]);
    const month = Number(dm[2]);
    let year = dm[3] ? Number(dm[3]) : Number(today.slice(0, 4));
    if (dm[3] && dm[3].length === 2) year += 2000;
    const build = (y: number) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    let out = build(year);
    // Sin año y la fecha ya pasó: se entiende el año que viene.
    if (!dm[3] && out < today) out = build(year + 1);
    return out;
  }
  return null;
}

/** Código de orden escrito de cualquier forma ("a5", "A-05", "a 05"). Devuelve "A-05" o null. */
export function parseOrderCode(input: string): string | null {
  const m = /^([a-z])\s*-?\s*(\d{1,2})$/i.exec(input.trim());
  return m ? `${m[1]!.toUpperCase()}-${m[2]!.padStart(2, "0")}` : null;
}

/** Texto libre limpio: sin espacios de más, sin saltos, máximo `max` caracteres. */
export function cleanText(input: string, max = 300): string {
  return input.replace(/\s+/g, " ").trim().slice(0, max);
}

/** «Nombre y celular»: separa un celular colombiano (si lo hay) del resto, que queda como nombre. */
export function splitNameAndPhone(raw: string): { name: string; phone: string | null } {
  const input = raw.slice(0, 200);
  // eslint-disable-next-line security/detect-unsafe-regex -- entrada acotada a 200 caracteres
  const m = /(?:\+?57)?[\s-]*(3\d{2})[\s-]?(\d{3})[\s-]?(\d{4})/.exec(input);
  if (!m) return { name: cleanText(input, 120), phone: null };
  const name = cleanText(input.replace(m[0], " "), 120);
  return { name, phone: `${m[1]}${m[2]}${m[3]}` };
}
