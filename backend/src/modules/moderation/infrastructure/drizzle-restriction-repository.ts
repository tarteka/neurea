import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { RestrictionRepository } from '../domain/restriction.ts';
import { domainReason, restriction } from './moderation.schema.ts';

export function drizzleRestrictionRepository(db: Database): RestrictionRepository {
  return {
    async reasons() {
      const rows = await db.select().from(domainReason);
      return new Map(rows.map((row) => [row.domain, row.reason]));
    },
    async setReason(domain, reason) {
      if (!reason) {
        await db.delete(domainReason).where(eq(domainReason.domain, domain));
        return;
      }
      await db
        .insert(domainReason)
        .values({ domain, reason })
        .onConflictDoUpdate({ target: domainReason.domain, set: { reason } });
    },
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
