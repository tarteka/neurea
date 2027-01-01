/** El origen público forma parte de cada identificador federado. */
export interface InstanceOriginRepository {
  /** Guarda `origin` solo si no había ninguno y devuelve el que queda guardado. */
  pin(origin: string): Promise<string>;
}

export class InstanceOriginMismatchError extends Error {
  constructor(pinned: string, configured: string) {
    super(
      `APP_ORIGIN es "${configured}" pero la instancia se creó con "${pinned}". ` +
        'Cambiar el dominio rompe la identidad federada.',
    );
    this.name = 'InstanceOriginMismatchError';
  }
}
