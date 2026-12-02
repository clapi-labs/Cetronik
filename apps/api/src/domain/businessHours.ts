/**
 * Horario para avisos al cliente por WhatsApp:
 * lunes a viernes, 9:30 a.m. a 6:00 p.m., hora de Colombia (UTC-5, sin horario de verano).
 * Lo que caiga fuera de horario se pospone a la próxima ventana.
 */
const OFFSET_MS = -5 * 60 * 60 * 1000;
const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 18 * 60;

/** Instante expresado como "reloj de pared" de Bogotá (leer con getters UTC). */
function toBogota(d: Date): Date {
  return new Date(d.getTime() + OFFSET_MS);
}
function fromBogota(b: Date): Date {
  return new Date(b.getTime() - OFFSET_MS);
}

export function isWithinBusinessHours(at: Date): boolean {
  const b = toBogota(at);
  const dow = b.getUTCDay(); // 0 domingo … 6 sábado
  if (dow === 0 || dow === 6) return false;
  const min = b.getUTCHours() * 60 + b.getUTCMinutes();
  return min >= OPEN_MIN && min < CLOSE_MIN;
}

/** Primer instante >= `at` en que se puede enviar un mensaje al cliente. */
export function nextBusinessWindow(at: Date): Date {
  if (isWithinBusinessHours(at)) return at;
  const b = toBogota(at);
  const min = b.getUTCHours() * 60 + b.getUTCMinutes();
  const dow = b.getUTCDay();
  const isWeekday = dow >= 1 && dow <= 5;

  const target = new Date(b);
  target.setUTCHours(9, 30, 0, 0);
  // Si es día hábil y aún no abre, se envía hoy a las 9:30; en otro caso, el siguiente día hábil.
  if (!(isWeekday && min < OPEN_MIN)) target.setUTCDate(target.getUTCDate() + 1);
  while (target.getUTCDay() === 0 || target.getUTCDay() === 6) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return fromBogota(target);
}
