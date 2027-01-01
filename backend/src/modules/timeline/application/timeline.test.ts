import { describe, expect, it } from 'vitest';
import type { PageCursor } from '../../../shared/domain/cursor.ts';
import { mergedTimeline, type TimelineSource } from './timeline.ts';

const item = (n: number, minute: number): PageCursor => ({
  id: `00000000-0000-7000-8000-00000000000${n}`,
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)),
});

/** Fuente en memoria que respeta el cursor, como la base de datos. */
const source =
  (items: PageCursor[]): TimelineSource<PageCursor> =>
  (limit, after) =>
    Promise.resolve(
      items
        .filter(
          (i) =>
            !after ||
            i.createdAt < after.createdAt ||
            (i.createdAt.getTime() === after.createdAt.getTime() && i.id < after.id),
        )
        .sort((a, b) => +b.createdAt - +a.createdAt || (a.id < b.id ? 1 : -1))
        .slice(0, limit),
    );

describe('mergedTimeline', () => {
  it('pagina dos fuentes sin duplicados ni huecos', async () => {
    const a = [item(1, 1), item(3, 3), item(5, 3), item(7, 7)];
    const b = [item(2, 2), item(4, 3), item(6, 6)];
    const timeline = mergedTimeline([source(a), source(b)]);
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await timeline(2, cursor);
      seen.push(...page.items.map((i) => i.id.at(-1)!));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(seen.join('')).toBe('7654321');
  });
});
