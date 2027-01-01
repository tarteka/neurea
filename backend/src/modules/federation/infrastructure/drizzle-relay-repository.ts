import { asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { RelayRepository } from '../domain/relay.ts';
import { relay } from './relay.schema.ts';

export function drizzleRelayRepository(db: Database): RelayRepository {
  return {
    list: () => db.select().from(relay).orderBy(asc(relay.createdAt)),
    async add(values) {
      const [row] = await db
        .insert(relay)
        .values(values)
        .onConflictDoNothing()
        .returning();
      return row ?? null;
    },
    async remove(id) {
      await db.delete(relay).where(eq(relay.id, id));
    },
    async findByFollowUri(followUri) {
      const [row] = await db.select().from(relay).where(eq(relay.followUri, followUri));
      return row ?? null;
    },
    async answer(id, state, actorUri) {
      await db.update(relay).set({ state, actorUri }).where(eq(relay.id, id));
    },
  };
}
