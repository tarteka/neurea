import { escapeHtml } from './escape.ts';

export const SHORTCODE_PATTERN =
  /(?<![\p{L}\p{N}:]):[A-Za-z0-9_]{2,32}:(?![\p{L}\p{N}:])/u;

export const emojiImg = (code: string, url: string) =>
  `<img class="emoji" src="${escapeHtml(url)}" alt="${escapeHtml(code)}" title="${escapeHtml(code)}">`;

/** Los nombres `:así:` que aparecen en unos textos. */
export function usedShortcodes(...texts: string[]): Set<string> {
  const pattern = new RegExp(SHORTCODE_PATTERN.source, 'gu');
  return new Set(
    texts.flatMap((text) =>
      [...text.matchAll(pattern)].map(([code]) => code.slice(1, -1)),
    ),
  );
}

/**
 * Pone las imágenes de los emoticonos de otro servidor en HTML ya saneado. Solo en
 * el texto, nunca dentro de una etiqueta, y solo con direcciones web.
 */
export function withRemoteEmojis(
  html: string,
  emojis: { shortcode: string; url: string }[],
): string {
  const urls = new Map(
    emojis
      .filter((emoji) => /^https?:\/\//i.test(emoji.url))
      .map((emoji) => [`:${emoji.shortcode}:`, emoji.url]),
  );
  if (!urls.size) return html;
  const pattern = new RegExp(SHORTCODE_PATTERN.source, 'gu');
  return html
    .split(/(<[^>]*>)/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(pattern, (code) => {
            const url = urls.get(code);
            return url ? emojiImg(code, url) : code;
          }),
    )
    .join('');
}

export interface RemoteEmoji {
  shortcode: string;
  url: string;
}

/** Deja cada imagen como su `:nombre:`, para quien no admite archivos. */
export const withoutEmojiImages = (html: string) =>
  html.replace(/<img class="emoji"[^>]*alt="([^"]*)"[^>]*>/g, '$1');
