import { InvalidInputError } from './errors.ts';

/** Posición en un orden cronológico. */
export interface PageCursor {
  createdAt: Date;
  id: string;
}

export const encodeCursor = ({ createdAt, id }: PageCursor) =>
  Buffer.from(`${createdAt.getTime()}_${id}`).toString('base64url');

export function decodeCursor(cursor: string): PageCursor {
  const match = /^(\d{1,15})_([0-9a-f-]{36})$/.exec(
    Buffer.from(cursor, 'base64url').toString(),
  );
  if (!match?.[1] || !match[2])
    throw new InvalidInputError('Cursor no válido.', 'bad_cursor');
  return { createdAt: new Date(Number(match[1])), id: match[2] };
}

/** Corta una lista pedida con un elemento de más y calcula el cursor siguiente. */
export function toPage<T extends PageCursor>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(last) : null };
}
