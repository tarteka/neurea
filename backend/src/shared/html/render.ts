import MarkdownIt from 'markdown-it';
import {
  escapeHtml,
  linkify,
  type Links,
  textToHtml,
} from '../../modules/federation/domain/html.ts';
import type { PostFormat } from '../../modules/posts/domain/post.ts';

// Sin HTML escrito a mano; sin imágenes (delatan a quien las abre) ni títulos o
// tablas, que otros servidores no muestran.
const markdown = new MarkdownIt({ html: false, breaks: true, linkify: false }).disable([
  'image',
  'table',
  'heading',
  'lheading',
  'hr',
  'reference',
]);

markdown.validateLink = (url) => /^(https?:|mailto:)/i.test(url.trim());

// Menciones, etiquetas y direcciones sueltas, pero no dentro de otro enlace.
markdown.renderer.rules.text = (tokens, index, _options, env) => {
  const depth = tokens
    .slice(0, index)
    .reduce(
      (open, token) =>
        open + (token.type === 'link_open' ? 1 : token.type === 'link_close' ? -1 : 0),
      0,
    );
  const content = tokens[index]!.content;
  return depth > 0 ? escapeHtml(content) : linkify(content, env as Links);
};

// Los títulos solo se activan para «Acerca de», y quedan por debajo del de su apartado.
const headingTag = (tag: string) => `h${Math.min(Number(tag.slice(1)) + 1, 6)}`;
markdown.renderer.rules.heading_open = (tokens, index) =>
  `<${headingTag(tokens[index]!.tag)}>`;
markdown.renderer.rules.heading_close = (tokens, index) =>
  `</${headingTag(tokens[index]!.tag)}>\n`;

markdown.renderer.rules.link_open = (tokens, index, options, _env, self) => {
  const token = tokens[index]!;
  token.attrSet('rel', 'nofollow noopener noreferrer');
  token.attrSet('target', '_blank');
  return self.renderToken(tokens, index, options);
};

/** El HTML de una publicación propia, escrita como texto plano o como Markdown. */
export function postHtml(text: string, format: PostFormat, links: Links): string {
  if (format !== 'markdown') return textToHtml(text, links);
  return markdown.render(text, { ...links }).trim();
}

/** El HTML de un texto que solo se ve aquí, como «Acerca de»: admite además títulos. */
export function pageHtml(text: string, links: Links): string {
  markdown.enable('heading');
  try {
    return markdown.render(text, { ...links }).trim();
  } finally {
    markdown.disable('heading');
  }
}
