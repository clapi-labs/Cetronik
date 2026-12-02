/** Normaliza celulares colombianos a E.164 (+57 3XXXXXXXXX). Devuelve null si no es válido. */
export function normalizeColombianMobile(input: string): string | null {
  let digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("57") && digits.length === 12) digits = digits.slice(2);
  if (!/^3\d{9}$/.test(digits)) return null;
  return `+57${digits}`;
}
