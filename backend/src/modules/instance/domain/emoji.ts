import { InvalidInputError } from '../../../shared/domain/errors.ts';

export const MAX_EMOJIS = 1000;
export const MAX_CATEGORY_LENGTH = 40;
export const MAX_EMOJI_BYTES = 512 * 1024;

export interface CustomEmoji {
  /** Lo que se escribe entre dos puntos. */
  shortcode: string;
  /** Para agruparlos en el selector. Vacía si no se indicó. */
  category: string;
  updatedAt: Date;
}

export interface EmojiRepository {
  list(): Promise<CustomEmoji[]>;
  image(shortcode: string): Promise<Uint8Array | null>;
  save(shortcode: string, image: Uint8Array, category: string): Promise<void>;
  remove(shortcode: string): Promise<void>;
}

export function checkShortcode(shortcode: string): string {
  if (!/^[A-Za-z0-9_]{2,32}$/.test(shortcode)) {
    throw new InvalidInputError(
      'El nombre del emoticono admite de 2 a 32 letras sin acento, números o «_».',
      'emoji_name',
    );
  }
  return shortcode;
}

export const normalizeCategory = (input: string) =>
  input
    .normalize('NFC')
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim()
    .slice(0, MAX_CATEGORY_LENGTH);

export const emojiPath = (emoji: CustomEmoji) =>
  `/api/emojis/${emoji.shortcode}?v=${emoji.updatedAt.getTime()}`;
