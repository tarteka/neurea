import sanitizeHtml from 'sanitize-html';

/** HTML remoto: solo formato de texto y enlaces. Sin imágenes, estilos ni scripts. */
export function sanitizeRemoteHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'br',
      'a',
      'span',
      'em',
      'strong',
      'b',
      'i',
      'u',
      's',
      'del',
      'code',
      'pre',
      'blockquote',
      'ul',
      'ol',
      'li',
    ],
    allowedAttributes: { a: ['href', 'rel', 'target'] },
    // Mastodon abrevia las URL ocultando partes con estas clases. «quote-inline»
    // marca el «RE: enlace» que sobra cuando se enseña la cita.
    allowedClasses: {
      span: ['invisible', 'ellipsis', 'quote-inline'],
      p: ['quote-inline'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      // Sin href absoluto no hay enlace: uno relativo apuntaría a nuestra instancia.
      a: (tagName, { href = '' }) => ({
        tagName,
        attribs: /^(https?:\/\/|mailto:)/i.test(href)
          ? { href, rel: 'nofollow noopener noreferrer ugc', target: '_blank' }
          : {},
      }),
    },
  });
}

/** Texto sin etiquetas, para nombres y avisos de contenido. */
export function htmlToText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .trim();
}
