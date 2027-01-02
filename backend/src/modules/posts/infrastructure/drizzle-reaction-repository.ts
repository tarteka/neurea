import { and, desc, eq, inArray, isNull, lt, notInArray, or, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { ReactionKind, ReactionRepository } from '../domain/reaction.ts';
import { reaction, remotePost } from './posts.schema.ts';

export function drizzleReactionRepository(db: Database): ReactionRepository {
  const match = (postId: string, kind: ReactionKind) =>
    and(eq(reaction.postId, postId), eq(reaction.kind, kind));
  return {
    async add(values) {
      const rows = await db
        .insert(reaction)
        .values(values)
        .onConflictDoNothing()
        .returning({ postId: reaction.postId });
      return rows.length === 1;
    },
    async find(postId, kind) {
      const [row] = await db.select().from(reaction).where(match(postId, kind));
      return row ?? null;
    },
    async remove(postId, kind) {
      await db.delete(reaction).where(match(postId, kind));
    },
    forPosts: async (ids) =>
      ids.length ? db.select().from(reaction).where(inArray(reaction.postId, ids)) : [],
    likes(limit, after, hiddenAccountIds) {
      return db
        .select({ postId: reaction.postId, createdAt: reaction.createdAt })
        .from(reaction)
        .innerJoin(remotePost, eq(remotePost.id, reaction.postId))
        .where(
          and(
            eq(reaction.kind, 'like'),
            isNull(remotePost.deletedAt),
            hiddenAccountIds.length
              ? notInArray(remotePost.accountId, hiddenAccountIds)
              : undefined,
            after
              ? or(
                  lt(reaction.createdAt, after.createdAt),
                  and(
                    eq(reaction.createdAt, after.createdAt),
                    sql`${reaction.postId} < ${after.id}`,
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(reaction.createdAt), desc(reaction.postId))
        .limit(limit);
    },
  };
}
