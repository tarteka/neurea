import { InvalidInputError } from '../../../shared/domain/errors.ts';
import type { SearchQuery } from './remote-account.ts';

const HANDLE = /^@?([a-z0-9_]([a-z0-9_.-]*[a-z0-9_])?)@([a-z0-9-]+(\.[a-z0-9-]+)+)$/i;

/** Admite `@usuario@dominio` o la URL del perfil. */
export function parseSearchQuery(input: string): SearchQuery {
  const value = input.trim();
  const match = HANDLE.exec(value);
  if (match) return { handle: `@${match[1]}@${match[3]!.toLowerCase()}` };
  if (/^https?:\/\//i.test(value) && URL.canParse(value)) return { url: new URL(value) };
  throw new InvalidInputError(
    'Escribe @usuario@dominio o la dirección del perfil.',
    'search_format',
  );
}
