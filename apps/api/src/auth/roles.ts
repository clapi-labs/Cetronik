import type { UserRole } from "@prisma/client";

/**
 * Qué puede hacer cada rol. Se decide en un solo lugar, por la ruta, antes de llegar a cada endpoint.
 *
 * - Desarrollador: todo. Es el único que ve Salud del sistema y Costos. No se asigna desde el portal: se pone a mano
 *   en la base.
 * - Dueño: todo lo del negocio. Es el rol de todas las cuentas que se crean en el portal.
 */

/** Cómo está funcionando el sistema y cuánto consume: solo el desarrollador. */
const DEV_ONLY = [/^\/system(\/|$)/];

/** Por qué este rol no puede usar esta ruta, o null si puede. `route` es el patrón (`/orders/:id`), no la URL. */
export function forbiddenReason(role: UserRole, route: string | undefined): string | null {
  if (role === "DEV" || !route) return null; // sin ruta: que responda el 404 de siempre
  return DEV_ONLY.some((re) => re.test(route)) ? "Esto solo lo ve el desarrollador" : null;
}
