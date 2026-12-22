/** Formato aceptado hoy: E.164 con 8 a 15 dígitos (el primero no puede ser 0). */
const INTERNATIONAL = /^[1-9]\d{7,14}$/;

/**
 * Normaliza el celular de un cliente a E.164 (+código + número). Devuelve null si no es válido.
 * - Sin «+» ni «00»: se toma como celular colombiano (10 dígitos que empiezan por 3, con o sin 57).
 * - Con «+» o «00»: es de cualquier país. Si es +57 se exige que sea un celular colombiano válido.
 * - `bare`: el número llega sin «+» pero ya con código de país (así lo entrega WhatsApp al contestar).
 */
export function normalizePhone(input: string, opts: { bare?: boolean } = {}): string | null {
  const raw = input.trim();
  const digits = raw.replace(/\D/g, "");
  const explicit = raw.startsWith("+") || raw.startsWith("00");
  if (!explicit && !opts.bare) return normalizeColombianMobile(raw);
  const d = raw.startsWith("00") ? digits.slice(2) : digits;
  if (d.startsWith("57")) return normalizeColombianMobile(d);
  return INTERNATIONAL.test(d) ? `+${d}` : null;
}

/** Normaliza celulares colombianos a E.164 (+57 3XXXXXXXXX). Devuelve null si no es válido. */
export function normalizeColombianMobile(input: string): string | null {
  let digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("57") && digits.length === 12) digits = digits.slice(2);
  if (!/^3\d{9}$/.test(digits)) return null;
  return `+57${digits}`;
}
