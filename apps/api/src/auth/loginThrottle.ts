/**
 * Bloqueo progresivo por usuario, además del límite por IP.
 * Tras FREE_ATTEMPTS fallos seguidos el usuario queda bloqueado 1 minuto; cada fallo extra duplica
 * la espera hasta MAX_LOCK_MS. Un login correcto lo reinicia. Nunca bloquea para siempre, para que un
 * atacante no pueda dejar al dueño sin acceso más de unos minutos.
 *
 * Vive en memoria: basta con una sola instancia de la API. Si se escala a varias, mover a Postgres o Redis.
 */
export const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 60_000;
export const MAX_LOCK_MS = 15 * 60_000;
const FORGET_AFTER_MS = 60 * 60_000; // un usuario sin fallos en una hora se olvida
const MAX_ENTRIES = 10_000;

interface Entry {
  fails: number;
  lockedUntil: number;
  lastFail: number;
}

export class LoginThrottle {
  private entries = new Map<string, Entry>();

  /** Milisegundos que faltan para poder intentar de nuevo; 0 si puede intentar ya. */
  retryAfter(username: string, now = Date.now()): number {
    const e = this.entries.get(username);
    return e ? Math.max(0, e.lockedUntil - now) : 0;
  }

  fail(username: string, now = Date.now()): void {
    this.prune(now);
    const e = this.entries.get(username) ?? { fails: 0, lockedUntil: 0, lastFail: 0 };
    e.fails += 1;
    e.lastFail = now;
    if (e.fails >= FREE_ATTEMPTS) {
      e.lockedUntil = now + Math.min(MAX_LOCK_MS, BASE_LOCK_MS * 2 ** (e.fails - FREE_ATTEMPTS));
    }
    this.entries.set(username, e);
  }

  succeed(username: string): void {
    this.entries.delete(username);
  }

  private prune(now: number) {
    if (this.entries.size < MAX_ENTRIES) return;
    for (const [k, e] of this.entries) if (now - e.lastFail > FORGET_AFTER_MS && e.lockedUntil < now) this.entries.delete(k);
  }
}
