import { asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { FollowedTagRepository } from '../domain/followed-tags.ts';
import { followedTag, tagServer } from './followed-tags.schema.ts';

export function drizzleFollowedTagRepository(db: Database): FollowedTagRepository {
  return {
    async tags() {
      const rows = await db.select().from(followedTag).orderBy(asc(followedTag.tag));
      return rows.map((row) => row.tag);
    },
    async add(tag) {
      await db.insert(followedTag).values({ tag }).onConflictDoNothing();
    },
    async remove(tag) {
      await db.delete(followedTag).where(eq(followedTag.tag, tag));
    },
    async servers() {
      const rows = await db.select().from(tagServer).orderBy(asc(tagServer.host));
      return rows.map((row) => row.host);
    },
    async setServers(hosts) {
      await db.transaction(async (tx) => {
        await tx.delete(tagServer);
        if (hosts.length)
          await tx.insert(tagServer).values(hosts.map((host) => ({ host })));
      });
    },
  };
}
