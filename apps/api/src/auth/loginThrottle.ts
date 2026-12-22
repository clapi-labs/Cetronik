import type { PrismaClient } from "@prisma/client";

/**
 * Bloqueo progresivo por usuario, además del límite por IP.
 * Tras FREE_ATTEMPTS fallos seguidos el usuario queda bloqueado 1 minuto; cada fallo extra duplica
 * la espera hasta MAX_LOCK_MS. Un login correcto lo reinicia. Nunca bloquea para siempre, para que un
 * atacante no pueda dejar al dueño sin acceso más de unos minutos.
 *
 * Vive en Postgres (tabla LoginAttempt): reiniciar la API no libera a un usuario bloqueado y varias instancias
 * comparten el mismo contador. El incremento es atómico en la base, así que intentos simultáneos no se pierden.
 */
export const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 60_000;
export const MAX_LOCK_MS = 15 * 60_000;
const FORGET_AFTER_MS = 60 * 60_000; // un usuario sin fallos en una hora se olvida
const PRUNE_CHANCE = 0.02; // limpieza de filas viejas en 1 de cada ~50 fallos

export const lockFor = (fails: number) => (fails >= FREE_ATTEMPTS ? Math.min(MAX_LOCK_MS, BASE_LOCK_MS * 2 ** Math.min(fails - FREE_ATTEMPTS, 20)) : 0);

export class LoginThrottle {
  constructor(private readonly prisma: PrismaClient) {}

  /** Milisegundos que faltan para poder intentar de nuevo; 0 si puede intentar ya. */
  async retryAfter(username: string, now = Date.now()): Promise<number> {
    const e = await this.prisma.loginAttempt.findUnique({ where: { username }, select: { lockedUntil: true } });
    return e ? Math.max(0, e.lockedUntil.getTime() - now) : 0;
  }

  async fail(username: string, now = Date.now()): Promise<void> {
    const at = new Date(now);
    // Los fallos de más de una hora atrás ya no cuentan: la fila parte de cero.
    const stale = new Date(now - FORGET_AFTER_MS);
    await this.prisma.loginAttempt.updateMany({ where: { username, lastFail: { lt: stale }, lockedUntil: { lt: at } }, data: { fails: 0 } });
    const row = await this.prisma.loginAttempt.upsert({
      where: { username },
      create: { username, fails: 1, lastFail: at },
      update: { fails: { increment: 1 }, lastFail: at },
      select: { fails: true },
    });
    const lock = lockFor(row.fails);
    if (lock) await this.prisma.loginAttempt.update({ where: { username }, data: { lockedUntil: new Date(now + lock) } });
    if (Math.random() < PRUNE_CHANCE) await this.prune(now);
  }

  async succeed(username: string): Promise<void> {
    await this.prisma.loginAttempt.deleteMany({ where: { username } });
  }

  private async prune(now: number) {
    await this.prisma.loginAttempt.deleteMany({ where: { lastFail: { lt: new Date(now - FORGET_AFTER_MS) }, lockedUntil: { lt: new Date(now) } } });
  }
}
