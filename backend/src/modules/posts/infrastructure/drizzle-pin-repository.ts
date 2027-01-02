import { desc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { PinRepository } from '../domain/pin.ts';
import { pinnedPost, post } from './posts.schema.ts';

export function drizzlePinRepository(db: Database): PinRepository {
  return {
    async add(postId) {
      await db.insert(pinnedPost).values({ postId }).onConflictDoNothing();
    },
    async remove(postId) {
      await db.delete(pinnedPost).where(eq(pinnedPost.postId, postId));
    },
    async list() {
      const rows = await db
        .select({ id: pinnedPost.postId })
        .from(pinnedPost)
        .innerJoin(post, eq(post.id, pinnedPost.postId))
        .where(isNull(post.deletedAt))
        .orderBy(desc(pinnedPost.createdAt), desc(pinnedPost.postId));
      return rows.map((row) => row.id);
    },
  };
}
