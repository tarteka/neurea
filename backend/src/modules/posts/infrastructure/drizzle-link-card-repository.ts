import { eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { LinkCardRepository } from '../domain/link-card.ts';
import { linkCard } from './posts.schema.ts';

export function drizzleLinkCardRepository(db: Database): LinkCardRepository {
  return {
    findByUrls(urls) {
      return db
        .select({
          id: linkCard.id,
          url: linkCard.url,
          title: linkCard.title,
          description: linkCard.description,
          hasImage: sql<boolean>`${linkCard.image} is not null`,
          fetchedAt: linkCard.fetchedAt,
        })
        .from(linkCard)
        .where(inArray(linkCard.url, urls));
    },
    async save(url, card) {
      const values = {
        title: card?.title ?? null,
        description: card?.description ?? '',
        image: card?.image ?? null,
        fetchedAt: new Date(),
      };
      await db
        .insert(linkCard)
        .values({ url, ...values })
        .onConflictDoUpdate({ target: linkCard.url, set: values });
    },
    async image(id) {
      const [row] = await db
        .select({ image: linkCard.image })
        .from(linkCard)
        .where(eq(linkCard.id, id));
      return row?.image ?? null;
    },
  };
}
