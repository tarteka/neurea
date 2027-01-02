import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { QuoteAuthorizationRepository } from '../domain/quote.ts';
import { quoteAuthorization } from './posts.schema.ts';

export function drizzleQuoteRepository(db: Database): QuoteAuthorizationRepository {
  const one = async (where: ReturnType<typeof and>) => {
    const [row] = await db.select().from(quoteAuthorization).where(where);
    return row ?? null;
  };
  const findFor = (postId: string, quotingUri: string) =>
    one(
      and(
        eq(quoteAuthorization.postId, postId),
        eq(quoteAuthorization.quotingUri, quotingUri),
      ),
    );
  return {
    find: (id) => one(eq(quoteAuthorization.id, id)),
    findFor,
    async create(data) {
      await db.insert(quoteAuthorization).values(data).onConflictDoNothing();
      return (await findFor(data.postId, data.quotingUri))!;
    },
    async revoke(id) {
      await db
        .update(quoteAuthorization)
        .set({ revokedAt: new Date() })
        .where(and(eq(quoteAuthorization.id, id), isNull(quoteAuthorization.revokedAt)));
    },
  };
}
