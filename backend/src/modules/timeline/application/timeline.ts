import { decodeCursor, type PageCursor, toPage } from '../../../shared/domain/cursor.ts';

/** Devuelve hasta `limit` elementos posteriores a `after`, del más reciente al más antiguo. */
export type TimelineSource<T extends PageCursor> = (
  limit: number,
  after: PageCursor | null,
) => Promise<T[]>;

const newestFirst = (a: PageCursor, b: PageCursor) =>
  b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1);

/** Mezcla varias fuentes con un único cursor. */
export function mergedTimeline<T extends PageCursor>(sources: TimelineSource<T>[]) {
  return async (limit: number, cursor: string | undefined) => {
    const after = cursor ? decodeCursor(cursor) : null;
    const rows = await Promise.all(sources.map((source) => source(limit + 1, after)));
    return toPage(rows.flat().sort(newestFirst), limit);
  };
}
