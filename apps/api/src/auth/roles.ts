import type { UserRole } from "@prisma/client";

/**
 * Qué puede hacer cada rol (#30). Se decide en un solo lugar, por la ruta, antes de llegar a cada endpoint: así una
 * ruta nueva queda permitida para el operador solo si no es de la contabilidad, y nunca para el de solo lectura si
 * cambia datos.
 *
 * - Dueño: todo.
 * - Operador: el día a día (equipos, chats, avisos, fotos, vender y el inventario), sin la contabilidad del taller,
 *   los gastos, el cierre del Almacén ni los usuarios. Ve la lista de precios (la usa al registrar) pero no la cambia.
 * - Solo lectura: ve lo mismo que el operador y no cambia nada (salvo su propia contraseña y sus sesiones).
 */
export const ROLES = ["OWNER", "OPERATOR", "VIEWER"] as const satisfies readonly UserRole[];

export const ROLE_LABEL: Record<UserRole, string> = { OWNER: "Dueño", OPERATOR: "Operador", VIEWER: "Solo lectura" };

/** Rutas (patrón de Fastify) que solo ve el dueño: el dinero del negocio y quién entra. */
const OWNER_ONLY = [/^\/dashboard(\/|$)/, /^\/expenses(\/|$)/, /^\/store\/report(\/|$)/, /^\/users(\/|$)/];

/** Rutas que todos ven pero solo el dueño cambia: lo que se le cobra al cliente. */
const OWNER_WRITES = [/^\/price-list(\/|$)/];

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Lo que cualquiera puede hacer con su propia sesión: cerrarla, cambiar su contraseña, cerrar un dispositivo. */
const OWN_ACCOUNT = /^\/auth\//;

/** Por qué este rol no puede usar esta ruta, o null si puede. `route` es el patrón (`/orders/:id`), no la URL. */
export function forbiddenReason(role: UserRole, method: string, route: string | undefined): string | null {
  if (role === "OWNER") return null;
  if (!route) return null; // ruta inexistente: que responda el 404 de siempre
  if (OWNER_ONLY.some((re) => re.test(route))) return "Esto solo lo ve el dueño del negocio";
  if (!SAFE_METHODS.has(method) && OWNER_WRITES.some((re) => re.test(route))) return "Solo el dueño del negocio cambia la lista de precios";
  if (role === "VIEWER" && !SAFE_METHODS.has(method) && !OWN_ACCOUNT.test(route)) return "Tu usuario es de solo lectura: puedes ver, pero no cambiar nada";
  return null;
}
