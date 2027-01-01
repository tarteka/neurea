import { InvalidInputError } from '../../../shared/domain/errors.ts';

export const MAX_EMOJIS = 200;
export const MAX_EMOJI_BYTES = 512 * 1024;

export interface CustomEmoji {
  /** Lo que se escribe entre dos puntos. */
  shortcode: string;
  updatedAt: Date;
}

export interface EmojiRepository {
  list(): Promise<CustomEmoji[]>;
  image(shortcode: string): Promise<Uint8Array | null>;
  save(shortcode: string, image: Uint8Array): Promise<void>;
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

export const emojiPath = (emoji: CustomEmoji) =>
  `/api/emojis/${emoji.shortcode}?v=${emoji.updatedAt.getTime()}`;
