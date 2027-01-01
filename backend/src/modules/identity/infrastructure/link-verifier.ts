import sanitizeHtml from 'sanitize-html';
import { safeGet } from '../../../shared/net/safe-get.ts';
import type { LinkVerifier } from '../domain/ports.ts';

const MAX_PAGE_BYTES = 1024 * 1024;

/** ¿Hay en el HTML un enlace `rel="me"` a alguna de estas direcciones? */
export function linksBack(html: string, profileUrls: string[]): boolean {
  // Pasar por el analizador descarta comentarios y el contenido de los scripts.
  const clean = sanitizeHtml(html, {
    allowedTags: ['a', 'link'],
    allowedAttributes: { a: ['href', 'rel'], link: ['href', 'rel'] },
  });
  return [...clean.matchAll(/<(?:a|link)\b[^>]*>/g)].some(([tag]) => {
    const rel = /\srel="([^"]*)"/.exec(tag)?.[1]?.toLowerCase().split(/\s+/);
    const href = /\shref="([^"]*)"/.exec(tag)?.[1];
    return rel?.includes('me') === true && profileUrls.includes(href ?? '');
  });
}

export function linkVerifier(options: {
  profileUrls: () => Promise<string[]>;
  allowPrivateAddress?: boolean;
}): LinkVerifier {
  return async (url) => {
    const html = await safeGet(url, {
      accept: 'text/html',
      maxBytes: MAX_PAGE_BYTES,
      ...(options.allowPrivateAddress && { allowPrivateAddress: true }),
    });
    return html !== null && linksBack(html, await options.profileUrls());
  };
}
