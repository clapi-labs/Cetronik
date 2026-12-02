/** Error de regla de negocio: se muestra tal cual a quien usa el sistema (HTTP 400). */
export class DomainError extends Error {}

/** Lo que se busca no existe (o es de otro negocio): HTTP 404. */
export class NotFoundError extends DomainError {}
