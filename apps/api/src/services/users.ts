import { Prisma, type PrismaClient, type UserRole } from "@prisma/client";
import { hashPassword, passwordProblem } from "../auth/password.js";
import { revokeOtherSessions } from "../auth/sessions.js";
import { DomainError, NotFoundError } from "../errors.js";

/**
 * Usuarios del negocio (#30): los crea, cambia y desactiva el dueño. Nadie se desactiva a sí
 * mismo, así que siempre queda al menos un dueño activo (el que está haciendo el cambio).
 */

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export interface NewUser {
  username: string;
  name: string;
  password: string;
}

export interface UserPatch {
  name?: string;
  active?: boolean;
}

const clean = (v: string) => v.trim().replace(/\s+/g, " ");

/** La cuenta del desarrollador solo la ve y la cambia otro desarrollador: para los demás no existe. */
export async function listUsers(prisma: PrismaClient, tenantId: string, actorRole: UserRole) {
  const rows = await prisma.user.findMany({
    where: { tenantId, ...(actorRole === "DEV" ? {} : { role: { not: "DEV" as const } }) },
    orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
      sessions: { orderBy: { lastSeenAt: "desc" }, take: 1, select: { lastSeenAt: true } },
    },
  });
  return rows.map(({ sessions, name, ...u }) => ({ ...u, name: name ?? u.username, lastSeenAt: sessions[0]?.lastSeenAt ?? null }));
}

export async function createUser(prisma: PrismaClient, tenantId: string, input: NewUser) {
  const username = input.username.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) throw new DomainError("El usuario va en minúsculas, sin espacios: de 3 a 32 letras, números, punto, guion o guion bajo");
  const name = clean(input.name);
  if (!name) throw new DomainError("Escribe el nombre de la persona");
  const problem = passwordProblem(input.password, username);
  if (problem) throw new DomainError(problem);
  try {
    const user = await prisma.user.create({
      data: { tenantId, username, name, passwordHash: await hashPassword(input.password) },
    });
    return { id: user.id, username: user.username };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new DomainError(`El usuario «${username}» ya existe; elige otro`);
    throw e;
  }
}

async function otherUserOrThrow(tx: Prisma.TransactionClient, tenantId: string, actorId: string, id: string) {
  if (id === actorId) throw new DomainError("Tu propio usuario no se cambia aquí: tu contraseña y tus sesiones están en Cuenta");
  const user = await tx.user.findFirst({ where: { id, tenantId } });
  const hidden = user?.role === "DEV" && (await tx.user.findUnique({ where: { id: actorId }, select: { role: true } }))?.role !== "DEV";
  if (!user || hidden) throw new NotFoundError("Usuario no encontrado");
  return user;
}

export async function updateUser(prisma: PrismaClient, tenantId: string, actorId: string, id: string, patch: UserPatch) {
  return prisma.$transaction(async (tx) => {
    // Un cambio a la vez: dos dueños que se desactivan al mismo tiempo no dejan el negocio sin dueño.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`users:${tenantId}`}))`;
    const user = await otherUserOrThrow(tx, tenantId, actorId, id);
    const data: Prisma.UserUpdateInput = {};
    if (patch.name !== undefined) {
      const name = clean(patch.name);
      if (!name) throw new DomainError("Escribe el nombre de la persona");
      data.name = name;
    }
    if (patch.active !== undefined) data.active = patch.active;
    const losesOwner = user.role === "OWNER" && user.active && patch.active === false;
    if (losesOwner) {
      const owners = await tx.user.count({ where: { tenantId, role: "OWNER", active: true, id: { not: id } } });
      if (owners === 0) throw new DomainError("El negocio debe tener al menos un dueño activo");
    }
    // Desactivar saca a la persona de todos sus dispositivos en el acto.
    if (patch.active === false && user.active) data.sessionVersion = { increment: 1 };
    const updated = await tx.user.update({ where: { id }, data });
    if (patch.active === false && user.active) await revokeOtherSessions(tx, id);
    return { id: updated.id, username: updated.username, name: updated.name ?? updated.username, role: updated.role, active: updated.active };
  });
}

/** El dueño le pone una contraseña nueva a otra persona (la olvidó): se cierran sus sesiones abiertas. */
export async function resetUserPassword(prisma: PrismaClient, tenantId: string, actorId: string, id: string, password: string) {
  await prisma.$transaction(async (tx) => {
    const user = await otherUserOrThrow(tx, tenantId, actorId, id);
    const problem = passwordProblem(password, user.username);
    if (problem) throw new DomainError(problem);
    await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), sessionVersion: { increment: 1 } } });
    await revokeOtherSessions(tx, id);
    // Con contraseña nueva, los fallos con la anterior no deben dejarlo bloqueado.
    await tx.loginAttempt.deleteMany({ where: { username: user.username } });
  });
}
