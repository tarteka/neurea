import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { RestrictionRepository } from '../domain/restriction.ts';
import { restriction } from './moderation.schema.ts';

export function drizzleRestrictionRepository(db: Database): RestrictionRepository {
  return {
    list: () => db.select().from(restriction).orderBy(asc(restriction.label)),
    async save(values) {
      await db
        .insert(restriction)
        .values(values)
        .onConflictDoUpdate({
          target: [restriction.kind, restriction.value],
          set: values,
        });
    },
    async remove(kind, value) {
      await db
        .delete(restriction)
        .where(and(eq(restriction.kind, kind), eq(restriction.value, value)));
    },
  };
}
