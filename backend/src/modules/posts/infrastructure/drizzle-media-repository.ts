import { and, count, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { MediaRepository } from '../domain/media.ts';
import { media, post } from './posts.schema.ts';

export function drizzleMediaRepository(db: Database): MediaRepository {
  const info = {
    id: media.id,
    accountId: media.accountId,
    mediaType: media.mediaType,
    width: media.width,
    height: media.height,
    postId: media.postId,
    size: sql<number>`octet_length(${media.data})`,
    description: media.description,
  };
  return {
    async insert(values) {
      const [row] = await db.insert(media).values(values).returning(info);
      if (!row) throw new Error('No se pudo guardar el archivo.');
      return row;
    },
    async find(id) {
      const [row] = await db.select(info).from(media).where(eq(media.id, id));
      return row ?? null;
    },
    async findPublished(id) {
      const [row] = await db
        .select({ ...info, visibility: post.visibility })
        .from(media)
        .innerJoin(post, eq(post.id, media.postId))
        .where(eq(media.id, id));
      return row ?? null;
    },
    async read(id, start, length) {
      // En SQL las posiciones empiezan en 1.
      const [row] = await db
        .select({
          chunk: sql<Buffer>`substring(${media.data} from ${start + 1}::int for ${length}::int)`,
        })
        .from(media)
        .where(eq(media.id, id));
      return row?.chunk ?? new Uint8Array();
    },
    async describe(id, accountId, description) {
      await db
        .update(media)
        .set({ description })
        .where(
          and(eq(media.id, id), eq(media.accountId, accountId), isNull(media.postId)),
        );
    },
    async attach(ids, postId) {
      if (!ids.length) return;
      await db.update(media).set({ postId }).where(inArray(media.id, ids));
    },
    async remove(ids) {
      if (ids.length) await db.delete(media).where(inArray(media.id, ids));
    },
    async removeByPost(postId) {
      await db.delete(media).where(eq(media.postId, postId));
    },
    async removePending(before) {
      await db
        .delete(media)
        .where(and(isNull(media.postId), lt(media.createdAt, before)));
    },
    async countPending() {
      const [row] = await db
        .select({ value: count() })
        .from(media)
        .where(isNull(media.postId));
      return row?.value ?? 0;
    },
  };
}
