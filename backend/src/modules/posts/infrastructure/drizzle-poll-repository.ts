import {
  and,
  count,
  countDistinct,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
} from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { PollVoteRepository } from '../domain/poll.ts';
import { pollVote, post } from './posts.schema.ts';

export function drizzlePollRepository(db: Database): PollVoteRepository {
  return {
    add: (postId, actorUri, option, multiple) =>
      db.transaction(async (tx) => {
        // Dos votos a la vez del mismo no deben colarse.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`${postId} ${actorUri}`}))`,
        );
        if (!multiple) {
          const [row] = await tx
            .select({ option: pollVote.option })
            .from(pollVote)
            .where(and(eq(pollVote.postId, postId), eq(pollVote.actorUri, actorUri)))
            .limit(1);
          if (row) return false;
        }
        const rows = await tx
          .insert(pollVote)
          .values({ postId, actorUri, option })
          .onConflictDoNothing()
          .returning({ option: pollVote.option });
        return rows.length === 1;
      }),
    async results(polls) {
      if (!polls.length) return new Map();
      const ids = polls.map((poll) => poll.id);
      const byOption = await db
        .select({ postId: pollVote.postId, option: pollVote.option, total: count() })
        .from(pollVote)
        .where(inArray(pollVote.postId, ids))
        .groupBy(pollVote.postId, pollVote.option);
      const voters = await db
        .select({ postId: pollVote.postId, total: countDistinct(pollVote.actorUri) })
        .from(pollVote)
        .where(inArray(pollVote.postId, ids))
        .groupBy(pollVote.postId);
      return new Map(
        polls.map(({ id, options }) => [
          id,
          {
            votes: Array.from(
              { length: options },
              (_, i) =>
                byOption.find((row) => row.postId === id && row.option === i)?.total ?? 0,
            ),
            voters: voters.find((row) => row.postId === id)?.total ?? 0,
          },
        ]),
      );
    },
    async voters(postId) {
      const rows = await db
        .selectDistinct({ actorUri: pollVote.actorUri })
        .from(pollVote)
        .where(eq(pollVote.postId, postId));
      return rows.map((row) => row.actorUri);
    },
    async pending(now) {
      const expires = sql`(${post.poll} ->> 'expiresAt')::timestamptz`;
      const at = sql`${now.toISOString()}::timestamptz`;
      const rows = await db
        .select({ id: post.id })
        .from(post)
        .where(
          and(
            isNotNull(post.poll),
            isNull(post.deletedAt),
            // Con votos nuevos, o cerrada desde el último envío.
            sql`(exists (select 1 from ${pollVote} where ${pollVote.postId} = ${post.id}
                and ${pollVote.createdAt} > coalesce(${post.pollSentAt}, '-infinity'))
              or (${expires} <= ${at} and coalesce(${post.pollSentAt}, '-infinity') < ${expires}))`,
          ),
        );
      return rows.map((row) => row.id);
    },
    async sent(postId, when) {
      await db.update(post).set({ pollSentAt: when }).where(eq(post.id, postId));
    },
  };
}
