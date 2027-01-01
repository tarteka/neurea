/** Errores de dominio que la capa HTTP traduce a códigos de estado. */
export class InvalidInputError extends Error {
  override name = 'InvalidInputError';
}
export class NotFoundError extends Error {
  override name = 'NotFoundError';
}
/** Existió y se eliminó. */
export class GoneError extends Error {
  override name = 'GoneError';
}
