import { matchesBlock } from './block.ts';

/** Medidas más suaves que el bloqueo, sobre una cuenta o un dominio entero. */
export interface Measures {
  /** Deja de verse, sin que lo sepa. En un dominio, solo a quien no se sigue. */
  silenced: boolean;
  /** Sus adjuntos salen ocultos hasta pulsar. */
  sensitive: boolean;
  /** No se muestran sus adjuntos ni sus imágenes de perfil. */
  rejectMedia: boolean;
}

export interface Restriction extends Measures {
  id: string;
  kind: 'account' | 'domain';
  /** IRI del actor, o dominio en minúsculas. */
  value: string;
  label: string;
}

export interface RestrictionRepository {
  /** Motivo público de cada dominio moderado. */
  reasons(): Promise<Map<string, string>>;
  /** Vacío lo borra. */
  setReason(domain: string, reason: string): Promise<void>;
  list(): Promise<Restriction[]>;
  save(restriction: Omit<Restriction, 'id'>): Promise<void>;
  remove(kind: Restriction['kind'], value: string): Promise<void>;
}

export interface Effective extends Measures {
  /** Silenciada la cuenta en concreto, no solo su dominio. */
  accountSilenced: boolean;
}

/** Lo que se aplica a un actor: la suma de lo suyo y lo de su dominio. */
export function effective(restrictions: Restriction[], actorUri: string): Effective {
  const matching = restrictions.filter((restriction) =>
    matchesBlock([{ ...restriction, createdAt: new Date(0) }], actorUri),
  );
  return {
    silenced: matching.some((r) => r.silenced),
    accountSilenced: matching.some((r) => r.silenced && r.kind === 'account'),
    sensitive: matching.some((r) => r.sensitive),
    rejectMedia: matching.some((r) => r.rejectMedia),
  };
}
