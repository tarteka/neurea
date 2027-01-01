/** Paginación como la de Mastodon: por identificador y con la cabecera `Link`. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { encodeCursor, type PageCursor } from '../../../shared/domain/cursor.ts';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import { parseStatusId, statusId } from './entities.ts';

/** Una entrada de cronología todavía sin traducir. */
export type Entry = PageCursor & { present: () => object };
export type Timeline = (
  limit: number,
  cursor: string | undefined,
) => Promise<{ items: Entry[] }>;

export const MAX_LIMIT = 40;
/** Páginas que se recorren hacia atrás para encontrar lo posterior a `min_id`. */
const MAX_WALK = 10;

const flag = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((value) => value === 'true' || value === '1');
export const pageSchema = z.object({
  max_id: z.string().max(100).optional(),
  since_id: z.string().max(100).optional(),
  min_id: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(0).default(20),
  local: flag,
  only_media: flag,
  exclude_replies: flag,
  exclude_reblogs: flag,
  pinned: flag,
});

export const cursorOf = (id: string) => {
  const found = parseStatusId(id);
  if (!found) throw new InvalidInputError('Identificador no válido.', 'bad_cursor');
  return found;
};

/** Negativo si `a` es más reciente que `b`. */
const order = (a: PageCursor, b: PageCursor) =>
  b.createdAt.getTime() - a.createdAt.getTime() ||
  (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export async function page(timeline: Timeline, query: z.infer<typeof pageSchema>) {
  const limit = Math.min(query.limit || 20, MAX_LIMIT);
  const start = query.max_id ? encodeCursor(cursorOf(query.max_id)) : undefined;
  const floor = query.min_id ?? query.since_id;
  if (!floor) return (await timeline(limit, start)).items;

  const until = cursorOf(floor);
  const newer: Entry[] = [];
  let cursor = start;
  for (let i = 0; i < MAX_WALK; i += 1) {
    const { items } = await timeline(MAX_LIMIT, cursor);
    const above = items.filter((item) => order(item, until) < 0);
    newer.push(...above);
    const last = items.at(-1);
    if (above.length < items.length || !last || items.length < MAX_LIMIT) break;
    cursor = encodeCursor(last);
  }
  // `min_id` pide lo inmediatamente posterior; `since_id`, lo más reciente.
  return query.min_id ? newer.slice(-limit) : newer.slice(0, limit);
}

/** `rel=next` y `rel=prev`, que es como paginan muchas aplicaciones. */
export function link(
  origin: string,
  request: FastifyRequest,
  reply: FastifyReply,
  entries: Entry[],
) {
  const first = entries[0];
  const last = entries.at(-1);
  if (!first || !last) return;
  const url = (name: string, value: string) => {
    const target = new URL(request.url, origin);
    for (const key of ['max_id', 'since_id', 'min_id']) target.searchParams.delete(key);
    target.searchParams.set(name, value);
    return target.href;
  };
  reply.header(
    'link',
    `<${url('max_id', statusId(last))}>; rel="next", <${url('min_id', statusId(first))}>; rel="prev"`,
  );
}
