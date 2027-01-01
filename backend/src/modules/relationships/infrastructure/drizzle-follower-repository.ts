import { asc, count, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { FollowerRepository } from '../domain/follower.ts';
import { follower } from './relationships.schema.ts';

export function drizzleFollowerRepository(db: Database): FollowerRepository {
  const columns = {
    actorUri: follower.actorUri,
    inboxUri: follower.inboxUri,
    sharedInboxUri: follower.sharedInboxUri,
    followUri: follower.followUri,
    state: follower.state,
  };
  return {
    async save({ actorUri, ...values }) {
      await db
        .insert(follower)
        .values({ actorUri, ...values })
        .onConflictDoUpdate({ target: follower.actorUri, set: values });
    },
    async find(actorUri) {
      const [row] = await db
        .select(columns)
        .from(follower)
        .where(eq(follower.actorUri, actorUri));
      return row ?? null;
    },
    async remove(actorUri) {
      await db.delete(follower).where(eq(follower.actorUri, actorUri));
    },
    list: (state = 'accepted') =>
      db
        .select(columns)
        .from(follower)
        .where(eq(follower.state, state))
        .orderBy(asc(follower.createdAt), asc(follower.actorUri)),
    async count() {
      const [row] = await db
        .select({ value: count() })
        .from(follower)
        .where(eq(follower.state, 'accepted'));
      return row?.value ?? 0;
    },
  };
}
