import { and, desc, eq, inArray, isNull, lt, notInArray, or, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { BookmarkRepository, BookmarkTarget } from '../domain/bookmark.ts';
import { bookmark, post, remotePost } from './posts.schema.ts';

export function drizzleBookmarkRepository(db: Database): BookmarkRepository {
  const match = ({ kind, id }: BookmarkTarget) =>
    eq(kind === 'local' ? bookmark.postId : bookmark.remotePostId, id);
  return {
    async add({ kind, id }) {
      await db
        .insert(bookmark)
        .values(kind === 'local' ? { postId: id } : { remotePostId: id })
        .onConflictDoNothing();
    },
    async remove(target) {
      await db.delete(bookmark).where(match(target));
    },
    async among(ids) {
      if (!ids.length) return new Set();
      const rows = await db
        .select()
        .from(bookmark)
        .where(or(inArray(bookmark.postId, ids), inArray(bookmark.remotePostId, ids)));
      return new Set(rows.map((row) => row.postId ?? row.remotePostId!));
    },
    async list(limit, after, hiddenAccountIds) {
      const rows = await db
        .select({ bookmark })
        .from(bookmark)
        .leftJoin(post, eq(post.id, bookmark.postId))
        .leftJoin(remotePost, eq(remotePost.id, bookmark.remotePostId))
        .where(
          and(
            isNull(post.deletedAt),
            isNull(remotePost.deletedAt),
            hiddenAccountIds.length
              ? or(
                  isNull(remotePost.accountId),
                  notInArray(remotePost.accountId, hiddenAccountIds),
                )
              : undefined,
            after
              ? or(
                  lt(bookmark.createdAt, after.createdAt),
                  and(
                    eq(bookmark.createdAt, after.createdAt),
                    sql`${bookmark.id} < ${after.id}`,
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(bookmark.createdAt), desc(bookmark.id))
        .limit(limit);
      return rows.map(({ bookmark: row }) => ({
        id: row.id,
        createdAt: row.createdAt,
        target: row.postId
          ? { kind: 'local' as const, id: row.postId }
          : { kind: 'remote' as const, id: row.remotePostId! },
      }));
    },
  };
}
