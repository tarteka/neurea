import { asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { FilterRepository } from '../domain/filter.ts';
import { contentFilter } from './moderation.schema.ts';

export function drizzleFilterRepository(db: Database): FilterRepository {
  const { id, phrase, action, createdAt } = contentFilter;
  return {
    list: () =>
      db
        .select({ id, phrase, action })
        .from(contentFilter)
        .orderBy(asc(createdAt), asc(id)),
    async save(value, chosen) {
      await db
        .insert(contentFilter)
        .values({ phrase: value, action: chosen })
        .onConflictDoUpdate({ target: phrase, set: { action: chosen } });
    },
    async update(filterId, value, chosen) {
      await db
        .update(contentFilter)
        .set({ phrase: value, action: chosen })
        .where(eq(id, filterId));
    },
    async remove(filterId) {
      await db.delete(contentFilter).where(eq(id, filterId));
    },
  };
}
