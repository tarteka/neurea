import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  notInArray,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { PageCursor } from '../../../shared/domain/cursor.ts';
import { contains } from '../../../shared/db/like.ts';
import type { Database } from '../../../shared/db/client.ts';
import type { RemotePostRepository } from '../domain/remote-post.ts';
import { remotePost } from './posts.schema.ts';

export function drizzleRemotePostRepository(db: Database): RemotePostRepository {
  const one = async (where: SQL) => {
    const [row] = await db.select().from(remotePost).where(where);
    return row ?? null;
  };
  const page = (where: SQL, limit: number, after: PageCursor | null) =>
    db
      .select()
      .from(remotePost)
      .where(
        and(
          where,
          isNull(remotePost.deletedAt),
          after
            ? sql`(${remotePost.createdAt}, ${remotePost.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`
            : undefined,
        ),
      )
      .orderBy(desc(remotePost.createdAt), desc(remotePost.id))
      .limit(limit);
  return {
    findById: (id) => one(eq(remotePost.id, id)),
    findByUri: (uri) => one(eq(remotePost.uri, uri)),
    findByIds: async (ids) =>
      ids.length ? db.select().from(remotePost).where(inArray(remotePost.id, ids)) : [],
    listReplies: (postId, excluded, limit) =>
      db
        .select()
        .from(remotePost)
        .where(
          and(
            eq(remotePost.replyToPostId, postId),
            isNull(remotePost.deletedAt),
            excluded.length ? notInArray(remotePost.accountId, excluded) : undefined,
          ),
        )
        .orderBy(asc(remotePost.createdAt))
        .limit(limit),
    async saveOwnVotes(id, options) {
      const rows = await db
        .update(remotePost)
        .set({ ownVotes: options })
        .where(and(eq(remotePost.id, id), isNull(remotePost.ownVotes)))
        .returning({ id: remotePost.id });
      if (rows.length !== 1) return false;
      // Se cuenta ya. El total bueno lo manda después su servidor y lo sustituye.
      const [row] = await db
        .select({ poll: remotePost.poll })
        .from(remotePost)
        .where(eq(remotePost.id, id));
      const poll = row?.poll;
      if (poll) {
        await db
          .update(remotePost)
          .set({
            poll: {
              ...poll,
              voters: poll.voters === null ? null : poll.voters + 1,
              options: poll.options.map((option, i) =>
                options.includes(i) ? { ...option, votes: option.votes + 1 } : option,
              ),
            },
          })
          .where(eq(remotePost.id, id));
      }
      return true;
    },
    async insert(post) {
      // Una lápida puesta por otra cuenta no vale: solo su autor puede borrarla.
      await db
        .insert(remotePost)
        .values(post)
        .onConflictDoUpdate({
          target: remotePost.uri,
          set: { ...post, deletedAt: null },
          setWhere: and(
            isNotNull(remotePost.deletedAt),
            ne(remotePost.accountId, post.accountId),
          )!,
        });
    },
    async update(post) {
      const { uri, accountId, contentHtml, contentWarning } = post;
      const { hasAttachments, attachments, tags, sensitive, poll, emojis } = post;
      const { quoteUri, quoteAuthorizationUri, quoteApproved, mentions } = post;
      await db
        .update(remotePost)
        .set({
          contentHtml,
          contentWarning,
          emojis,
          hasAttachments,
          attachments,
          tags,
          mentions,
          sensitive,
          poll,
          quoteUri,
          quoteAuthorizationUri,
          quoteApproved,
        })
        .where(
          and(
            eq(remotePost.uri, uri),
            eq(remotePost.accountId, accountId),
            isNull(remotePost.deletedAt),
          ),
        );
    },
    listByQuoteAuthorization: (uri) =>
      db.select().from(remotePost).where(eq(remotePost.quoteAuthorizationUri, uri)),
    async revokeQuote(id) {
      await db
        .update(remotePost)
        .set({ quoteApproved: false })
        .where(eq(remotePost.id, id));
    },
    async markDeleted(uri, accountId) {
      const erased = {
        contentHtml: '',
        contentWarning: null,
        attachments: [],
        tags: [],
        mentions: [],
        poll: null,
        deletedAt: new Date(),
      };
      await db
        .insert(remotePost)
        .values({ uri, accountId, url: uri, createdAt: new Date(), ...erased })
        .onConflictDoUpdate({
          target: remotePost.uri,
          set: erased,
          setWhere: eq(remotePost.accountId, accountId),
        });
    },
    async list(accountIds, limit, after, followed) {
      const sources: (SQL | undefined)[] = [];
      if (accountIds.length) sources.push(inArray(remotePost.accountId, accountIds));
      if (followed?.tags.length) {
        const excluded = followed.excludedAccountIds;
        sources.push(
          and(
            inArray(remotePost.visibility, ['public', 'unlisted']),
            or(
              ...followed.tags.map(
                (tag) => sql`${remotePost.tags} @> ${JSON.stringify([tag])}::jsonb`,
              ),
            ),
            excluded.length ? notInArray(remotePost.accountId, excluded) : undefined,
          ),
        );
      }
      if (!sources.length) return [];
      return page(
        and(or(...sources), ne(remotePost.visibility, 'direct'))!,
        limit,
        after,
      );
    },
    listDirect: (limit, after) => page(eq(remotePost.visibility, 'direct'), limit, after),
    listPublic: (excluded, limit, after) =>
      page(
        and(
          eq(remotePost.visibility, 'public'),
          excluded.length ? notInArray(remotePost.accountId, excluded) : undefined,
        )!,
        limit,
        after,
      ),
    search(text, excluded, limit, after) {
      // El contenido es HTML saneado: se comparan el texto y la consulta escapada.
      const plain = sql`regexp_replace(regexp_replace(${remotePost.contentHtml}, '</p>|<br ?/?>', ' ', 'g'), '<[^>]*>', '', 'g')`;
      const escaped = text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
      return page(
        and(
          or(
            sql`${plain} ilike ${contains(escaped)}`,
            ilike(remotePost.contentWarning, contains(text)),
          ),
          excluded.length ? notInArray(remotePost.accountId, excluded) : undefined,
        )!,
        limit,
        after,
      );
    },
    listByReplyUri: (uri) =>
      db
        .select()
        .from(remotePost)
        .where(and(eq(remotePost.inReplyToUri, uri), isNull(remotePost.deletedAt)))
        .orderBy(asc(remotePost.createdAt))
        .limit(100),
  };
}
