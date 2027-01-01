import { escapeHtml } from '../../../shared/html/escape.ts';
import { MENTION_PATTERN, type Mention } from '../../posts/domain/mention.ts';
import { emojiImg, SHORTCODE_PATTERN } from '../../../shared/html/emojis.ts';
import { HASHTAG_PATTERN } from '../../posts/domain/tags.ts';

export { escapeHtml };

// La puntuación final de una frase no forma parte del enlace.
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]}]/;
const TOKEN = new RegExp(
  `${URL_PATTERN.source}|${MENTION_PATTERN.source}|${HASHTAG_PATTERN.source}|${SHORTCODE_PATTERN.source}`,
  'giu',
);

export interface Links {
  mentions?: Mention[];
  /** Dirección de la página de etiquetas, terminada en barra. */
  tagBase?: string | undefined;
  /** La mención se ve como se escribió, con su servidor. */
  fullMentions?: boolean;
  /** Emoticonos propios: nombre y dirección de la imagen. */
  emojis?: Map<string, string>;
}

export function linkify(text: string, links: Links): string {
  const parts: string[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [token] = match;
    parts.push(escapeHtml(text.slice(last, match.index)), link(token, links));
    last = match.index + token.length;
  }
  return parts.join('') + escapeHtml(text.slice(last));
}

function link(token: string, links: Links): string {
  const { mentions = [], tagBase, fullMentions, emojis } = links;
  if (token.startsWith(':')) {
    const url = emojis?.get(token.slice(1, -1));
    return url ? emojiImg(token, url) : escapeHtml(token);
  }
  if (token.startsWith('#')) {
    if (!tagBase) return escapeHtml(token);
    const tag = token.slice(1);
    const href = escapeHtml(tagBase + encodeURIComponent(tag.toLowerCase()));
    return `<a href="${href}" class="mention hashtag" rel="tag">#<span>${escapeHtml(tag)}</span></a>`;
  }
  if (!token.startsWith('@')) {
    const url = escapeHtml(token);
    return `<a href="${url}" rel="nofollow noopener noreferrer" target="_blank">${url}</a>`;
  }
  const handle = token.slice(1).toLowerCase();
  const mention = mentions.find((m) => m.handle.toLowerCase() === handle);
  if (!mention) return escapeHtml(token);
  const user = escapeHtml(fullMentions ? token.slice(1) : (token.split('@')[1] ?? ''));
  return `<span class="h-card"><a href="${escapeHtml(mention.url)}" class="u-url mention">@<span>${user}</span></a></span>`;
}

/** Texto plano a HTML: párrafos, saltos y enlaces; todo lo demás escapado. */
export function textToHtml(text: string, links: Links = {}): string {
  if (!text) return '';
  return text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${linkify(paragraph, links).replaceAll('\n', '<br>')}</p>`)
    .join('');
}
