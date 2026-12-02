/**
 * Códigos de orden: una letra + dos dígitos (A-00, A-01 … A-99, B-00 … Z-99).
 * Son 2.600 combinaciones. Al llegar a Z-99 se vuelve a A-00, saltando los
 * códigos que todavía están en uso (equipos aún no entregados ni reciclados).
 */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TOTAL = LETTERS.length * 100;
const FORMAT = /^([A-Z])-(\d{2})$/;

export function parseCode(code: string): number {
  const m = FORMAT.exec(code);
  if (!m) throw new Error(`Código de orden inválido: ${code}`);
  return LETTERS.indexOf(m[1]!) * 100 + Number(m[2]);
}

export function formatCode(index: number): string {
  const i = ((index % TOTAL) + TOTAL) % TOTAL;
  const letter = LETTERS[Math.floor(i / 100)]!;
  return `${letter}-${String(i % 100).padStart(2, "0")}`;
}

/** Siguiente código tras `last`, sin comprobar si está en uso. */
export function nextCode(last: string | null): string {
  return last === null ? formatCode(0) : formatCode(parseCode(last) + 1);
}

/** Siguiente código libre; `inUse` indica si un código sigue asignado a un equipo activo. */
export function nextAvailableCode(last: string | null, inUse: (code: string) => boolean): string {
  let candidate = nextCode(last);
  for (let tries = 0; tries < TOTAL; tries++) {
    if (!inUse(candidate)) return candidate;
    candidate = nextCode(candidate);
  }
  throw new Error("No hay códigos de orden disponibles: los 2.600 están en uso");
}

/** Acepta variantes que Daniel pueda escribir ("a5", "A 05", "a-05") y devuelve "A-05". */
export function normalizeCode(input: string): string | null {
  const m = /^\s*([a-zA-Z])\s*[-\s]?\s*(\d{1,2})\s*$/.exec(input);
  if (!m) return null;
  return `${m[1]!.toUpperCase()}-${m[2]!.padStart(2, "0")}`;
}
