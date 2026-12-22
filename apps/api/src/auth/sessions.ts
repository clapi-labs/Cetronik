import type { Prisma, PrismaClient, UserRole } from "@prisma/client";
import { deviceLabel } from "./device.js";
import { SESSION_TTL_SECONDS, type SessionPayload } from "./session.js";

/**
 * Sesiones por dispositivo (#29). El token firmado lleva el id de su sesión; la sesión vive en la base, así que
 * cerrarla (desde ese dispositivo o desde otro) deja el token sin valor aunque alguien haya copiado la cookie.
 */

/** Cada cuánto se anota «visto por última vez»: no hace falta escribir en la base en cada petición. */
const TOUCH_EVERY_MS = 10 * 60_000;
/** Las sesiones cerradas o vencidas se borran pasado este tiempo (solo sirven para que el dueño las vea un rato). */
const KEEP_CLOSED_MS = 30 * 86_400_000;

const expiry = (now: Date) => new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

export async function openSession(prisma: PrismaClient, userId: string, userAgent: string | undefined, now = new Date()) {
  // De paso, se limpian las sesiones viejas de este usuario.
  const old = new Date(now.getTime() - KEEP_CLOSED_MS);
  await prisma.userSession.deleteMany({ where: { userId, OR: [{ revokedAt: { lt: old } }, { expiresAt: { lt: old } }] } });
  return prisma.userSession.create({ data: { userId, device: deviceLabel(userAgent), createdAt: now, lastSeenAt: now, expiresAt: expiry(now) } });
}

/** Quién está detrás de una sesión válida: su rol decide qué puede hacer. */
export interface SessionUser {
  role: UserRole;
  name: string;
}

/** La sesión de una petición: lo que dice el token más quién es el usuario ahora (su rol puede haber cambiado). */
export type Session = SessionPayload & SessionUser;

const USER_FIELDS = { tenantId: true, sessionVersion: true, active: true, role: true, name: true, username: true } as const;
type UserRow = { tenantId: string; sessionVersion: number; active: boolean; role: UserRole; name: string | null; username: string };

const valid = (user: UserRow | null | undefined, s: SessionPayload): user is UserRow =>
  !!user && user.active && user.tenantId === s.tid && user.sessionVersion === s.sv;

const toSessionUser = (u: UserRow): SessionUser => ({ role: u.role, name: u.name ?? u.username });

/**
 * ¿El token sigue valiendo? El usuario debe existir, estar activo, seguir en ese negocio y no haber cerrado todas sus
 * sesiones; si el token trae sesión, además esa sesión debe seguir abierta. Los tokens sin sesión (emitidos antes)
 * valen hasta que el portal los cambia por uno con sesión (ver /auth/me). Devuelve el usuario, o null.
 */
export async function liveSessionUser(prisma: PrismaClient, s: SessionPayload, now = new Date()): Promise<SessionUser | null> {
  if (!s.sid) {
    const user = await prisma.user.findUnique({ where: { id: s.uid }, select: USER_FIELDS });
    return valid(user, s) ? toSessionUser(user) : null;
  }
  const row = await prisma.userSession.findUnique({
    where: { id: s.sid },
    select: { userId: true, revokedAt: true, lastSeenAt: true, user: { select: USER_FIELDS } },
  });
  if (!row || row.revokedAt || row.userId !== s.uid || !valid(row.user, s)) return null;
  if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await prisma.userSession.update({ where: { id: s.sid }, data: { lastSeenAt: now } });
  }
  return toSessionUser(row.user);
}

/** La sesión se renovó (sesión deslizante): vence 14 días después de ahora. */
export async function extendSession(prisma: PrismaClient, sid: string, now = new Date()) {
  await prisma.userSession.update({ where: { id: sid }, data: { expiresAt: expiry(now), lastSeenAt: now } });
}

export async function listSessions(prisma: PrismaClient, userId: string, currentSid: string | undefined, now = new Date()) {
  const rows = await prisma.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
    select: { id: true, device: true, createdAt: true, lastSeenAt: true },
  });
  return rows.map((r) => ({ ...r, current: r.id === currentSid }));
}

/** Cierra una sesión del usuario. Falso si no existe, no es suya o ya estaba cerrada. */
export async function revokeSession(prisma: PrismaClient, userId: string, sid: string, now = new Date()): Promise<boolean> {
  const { count } = await prisma.userSession.updateMany({ where: { id: sid, userId, revokedAt: null }, data: { revokedAt: now } });
  return count > 0;
}

/** Cierra todas las sesiones del usuario, salvo (si se indica) la de este dispositivo. */
export async function revokeOtherSessions(prisma: Prisma.TransactionClient, userId: string, keepSid?: string, now = new Date()) {
  await prisma.userSession.updateMany({ where: { userId, revokedAt: null, ...(keepSid ? { id: { not: keepSid } } : {}) }, data: { revokedAt: now } });
}
