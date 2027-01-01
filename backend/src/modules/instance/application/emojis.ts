import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import {
  checkShortcode,
  type EmojiRepository,
  MAX_EMOJIS,
  normalizeCategory,
} from '../domain/emoji.ts';

export function emojiUseCases(deps: {
  emojis: EmojiRepository;
  processImage: (input: Uint8Array) => Promise<Uint8Array>;
}) {
  const { emojis } = deps;
  return {
    list: () => emojis.list(),

    async image(shortcode: string) {
      const found = await emojis.image(shortcode);
      if (!found) throw new NotFoundError('No existe el emoticono.');
      return found;
    },

    /** Con un nombre que ya existe, cambia la imagen. */
    async add(shortcode: string, input: Uint8Array, category = '') {
      checkShortcode(shortcode);
      const known = await emojis.list();
      if (
        known.length >= MAX_EMOJIS &&
        !known.some((emoji) => emoji.shortcode === shortcode)
      ) {
        throw new InvalidInputError(
          `Máximo ${MAX_EMOJIS} emoticonos.`,
          'too_many_emojis',
          { max: MAX_EMOJIS },
        );
      }
      const image = await deps.processImage(input);
      await emojis.save(shortcode, image, normalizeCategory(category));
    },

    remove: (shortcode: string) => emojis.remove(shortcode),
  };
}

export type EmojiUseCases = ReturnType<typeof emojiUseCases>;
