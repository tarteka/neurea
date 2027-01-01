import { MENTION_PATTERN, type Mention } from '../../posts/domain/mention.ts';
import { HASHTAG_PATTERN } from '../../posts/domain/tags.ts';

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);

// La puntuación final de una frase no forma parte del enlace.
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]}]/;
const TOKEN = new RegExp(
  `${URL_PATTERN.source}|${MENTION_PATTERN.source}|${HASHTAG_PATTERN.source}`,
  'giu',
);

interface Links {
  mentions: Mention[];
  /** Dirección de la página de etiquetas, terminada en barra. */
  tagBase: string | undefined;
}

function linkify(text: string, links: Links): string {
  const parts: string[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [token] = match;
    parts.push(escapeHtml(text.slice(last, match.index)), link(token, links));
    last = match.index + token.length;
  }
  return parts.join('') + escapeHtml(text.slice(last));
}

function link(token: string, { mentions, tagBase }: Links): string {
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
  const user = escapeHtml(token.split('@')[1] ?? '');
  return `<span class="h-card"><a href="${escapeHtml(mention.url)}" class="u-url mention">@<span>${user}</span></a></span>`;
}

/** Texto plano a HTML: párrafos, saltos y enlaces; todo lo demás escapado. */
export function textToHtml(
  text: string,
  mentions: Mention[] = [],
  tagBase?: string,
): string {
  if (!text) return '';
  return text
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p>${linkify(paragraph, { mentions, tagBase }).replaceAll('\n', '<br>')}</p>`,
    )
    .join('');
}
