import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { contains } from '../../../shared/db/like.ts';
import type { Database } from '../../../shared/db/client.ts';
import type { PostRepository } from '../domain/post.ts';
import { post } from './posts.schema.ts';

const arrayHas = (column: typeof post.tags, value: string) =>
  sql`${column} @> ${JSON.stringify([value])}::jsonb`;

const open = inArray(post.visibility, ['public', 'unlisted']);

export function drizzlePostRepository(db: Database): PostRepository {
  return {
    async insert(values) {
      const [row] = await db.insert(post).values(values).returning();
      if (!row) throw new Error('No se pudo guardar la publicación.');
      return row;
    },
    async findById(id) {
      const [row] = await db.select().from(post).where(eq(post.id, id));
      return row ?? null;
    },
    list(limit, after, { tag, open: onlyOpen, direct, text, publicOnly } = {}) {
      const visibility = direct
        ? eq(post.visibility, 'direct')
        : ne(post.visibility, 'direct');
      return db
        .select()
        .from(post)
        .where(
          and(
            isNull(post.deletedAt),
            tag ? arrayHas(post.tags, tag) : undefined,
            text
              ? or(
                  ilike(post.content, contains(text)),
                  ilike(post.contentWarning, contains(text)),
                )
              : visibility,
            onlyOpen ? open : undefined,
            publicOnly ? eq(post.visibility, 'public') : undefined,
            after
              ? sql`(${post.createdAt}, ${post.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`
              : undefined,
          ),
        )
        .orderBy(desc(post.createdAt), desc(post.id))
        .limit(limit);
    },
    async update(id, authorId, changes) {
      const [row] = await db
        .update(post)
        .set(changes)
        .where(and(eq(post.id, id), eq(post.authorId, authorId), isNull(post.deletedAt)))
        .returning();
      return row ?? null;
    },
    listReplies(id, limit) {
      return db
        .select()
        .from(post)
        .where(and(eq(post.inReplyToId, id), isNull(post.deletedAt)))
        .orderBy(asc(post.createdAt), asc(post.id))
        .limit(limit);
    },
    async children({ id, remoteUri }) {
      const matches = [
        id ? eq(post.inReplyToId, id) : undefined,
        remoteUri ? sql`${post.remoteParent} ->> 'uri' = ${remoteUri}` : undefined,
      ];
      if (!id && !remoteUri) return [];
      return db
        .select()
        .from(post)
        .where(or(...matches))
        .orderBy(asc(post.createdAt), asc(post.id))
        .limit(100);
    },
    async setQuote(id, quote) {
      await db
        .update(post)
        .set({ quote })
        .where(and(eq(post.id, id), isNull(post.deletedAt)));
    },
    listByQuoteAuthorization(uri) {
      return db
        .select()
        .from(post)
        .where(sql`${post.quote} ->> 'authorizationUri' = ${uri}`);
    },
    async count() {
      const [row] = await db
        .select({ value: count() })
        .from(post)
        .where(and(isNull(post.deletedAt), open));
      return row?.value ?? 0;
    },
    async markDeleted(id, authorId) {
      const rows = await db
        .update(post)
        .set({
          content: '',
          contentWarning: null,
          tags: [],
          attachments: [],
          poll: null,
          quote: null,
          deletedAt: new Date(),
        })
        .where(and(eq(post.id, id), eq(post.authorId, authorId), isNull(post.deletedAt)))
        .returning({ id: post.id });
      return rows.length === 1;
    },
  };
}
