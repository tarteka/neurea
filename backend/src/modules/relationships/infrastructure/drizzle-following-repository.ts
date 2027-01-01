import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { FollowingRepository } from '../domain/following.ts';
import { following } from './relationships.schema.ts';

export function drizzleFollowingRepository(db: Database): FollowingRepository {
  return {
    async add(accountId, followUri) {
      const rows = await db
        .insert(following)
        .values({ accountId, followUri })
        .onConflictDoNothing()
        .returning({ accountId: following.accountId });
      return rows.length === 1;
    },
    async find(accountId) {
      const [row] = await db
        .select()
        .from(following)
        .where(eq(following.accountId, accountId));
      return row ?? null;
    },
    async accept(accountId, followUri) {
      await db
        .update(following)
        .set({ state: 'accepted' })
        .where(
          and(eq(following.accountId, accountId), eq(following.followUri, followUri)),
        );
    },
    async remove(accountId) {
      await db.delete(following).where(eq(following.accountId, accountId));
    },
    list: () => db.select().from(following).orderBy(asc(following.createdAt)),
  };
}
