import { InvalidInputError } from '../../../shared/domain/errors.ts';

export interface Block {
  id: string;
  kind: 'account' | 'domain';
  /** IRI del actor, o dominio en minúsculas. */
  value: string;
  /** Cómo se muestra: @usuario@dominio o el dominio. */
  label: string;
  createdAt: Date;
}

export interface BlockRepository {
  add(block: Pick<Block, 'kind' | 'value' | 'label'>): Promise<Block>;
  remove(id: string): Promise<void>;
  list(): Promise<Block[]>;
}

/** Pregunta que hacen los demás módulos antes de aceptar o enviar algo. */
export type IsBlocked = (uri: string) => Promise<boolean>;

/** Un dominio bloqueado incluye sus subdominios. */
export function matchesBlock(blocks: Block[], uri: string): boolean {
  const host = URL.canParse(uri) ? new URL(uri).hostname : null;
  return blocks.some(({ kind, value }) =>
    kind === 'account'
      ? value === uri
      : host !== null && (host === value || host.endsWith(`.${value}`)),
  );
}

export function parseDomain(input: string): string {
  const value = input.trim().toLowerCase();
  const url = `https://${value}`;
  if (!value.includes('.') || !URL.canParse(url) || new URL(url).host !== value) {
    throw new InvalidInputError(
      'Escribe solo el dominio, como ejemplo.social.',
      'domain_format',
    );
  }
  return value;
}
