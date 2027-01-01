import { asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { EmojiRepository } from '../domain/emoji.ts';
import { customEmoji } from './instance.schema.ts';

export function drizzleEmojiRepository(db: Database): EmojiRepository {
  return {
    list() {
      return db
        .select({
          shortcode: customEmoji.shortcode,
          category: customEmoji.category,
          updatedAt: customEmoji.updatedAt,
        })
        .from(customEmoji)
        .orderBy(asc(customEmoji.shortcode));
    },
    async image(shortcode) {
      const [row] = await db
        .select({ image: customEmoji.image })
        .from(customEmoji)
        .where(eq(customEmoji.shortcode, shortcode));
      return row?.image ?? null;
    },
    async save(shortcode, image, category) {
      const values = { image, category, updatedAt: new Date() };
      await db
        .insert(customEmoji)
        .values({ shortcode, ...values })
        .onConflictDoUpdate({ target: customEmoji.shortcode, set: values });
    },
    async remove(shortcode) {
      await db.delete(customEmoji).where(eq(customEmoji.shortcode, shortcode));
    },
  };
}
