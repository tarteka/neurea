import { inArray } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { MutedThreadRepository } from '../domain/muted-thread.ts';
import { mutedThread } from './moderation.schema.ts';

export function drizzleMutedThreadRepository(db: Database): MutedThreadRepository {
  return {
    async add(uri) {
      await db.insert(mutedThread).values({ uri }).onConflictDoNothing();
    },
    async remove(uris) {
      await db.delete(mutedThread).where(inArray(mutedThread.uri, uris));
    },
    async includesAny(uris) {
      if (!uris.length) return false;
      const found = await db
        .select({ uri: mutedThread.uri })
        .from(mutedThread)
        .where(inArray(mutedThread.uri, uris))
        .limit(1);
      return found.length > 0;
    },
  };
}
