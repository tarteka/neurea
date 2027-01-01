import { and, desc, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { BoostRepository } from '../domain/remote-post.ts';
import { boost, remotePost } from './posts.schema.ts';

export function drizzleBoostRepository(db: Database): BoostRepository {
  return {
    async add(values) {
      await db.insert(boost).values(values).onConflictDoNothing();
    },
    async remove(accountId, activityUri) {
      await db
        .delete(boost)
        .where(and(eq(boost.accountId, accountId), eq(boost.activityUri, activityUri)));
    },
    async list(accountIds, excludedAuthorIds, limit, after) {
      if (!accountIds.length) return [];
      return db
        .select({
          id: boost.id,
          accountId: boost.accountId,
          createdAt: boost.createdAt,
          post: remotePost,
        })
        .from(boost)
        .innerJoin(remotePost, eq(boost.postId, remotePost.id))
        .where(
          and(
            inArray(boost.accountId, accountIds),
            isNull(remotePost.deletedAt),
            excludedAuthorIds.length
              ? notInArray(remotePost.accountId, excludedAuthorIds)
              : undefined,
            after
              ? sql`(${boost.createdAt}, ${boost.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`
              : undefined,
          ),
        )
        .orderBy(desc(boost.createdAt), desc(boost.id))
        .limit(limit);
    },
  };
}
