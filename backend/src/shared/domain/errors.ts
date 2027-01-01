/** Errores de dominio que la capa HTTP traduce a códigos de estado. */
export class InvalidInputError extends Error {
  override name = 'InvalidInputError';
  /** Identifica el mensaje para que la web lo traduzca; `values`, sus huecos. */
  readonly code: string | undefined;
  readonly values: Record<string, string | number> | undefined;
  constructor(message: string, code?: string, values?: Record<string, string | number>) {
    super(message);
    this.code = code;
    this.values = values;
  }
}
export class NotFoundError extends Error {
  override name = 'NotFoundError';
}
/** Existió y se eliminó. */
export class GoneError extends Error {
  override name = 'GoneError';
}
