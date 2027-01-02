import { describe, expect, it } from 'vitest';
import { pageHtml, postHtml } from './render.ts';

const links = { mentions: [], tagBase: '/etiquetas/' };
const html = (text: string) => postHtml(text, 'markdown', links);

describe('Markdown', () => {
  it('aplica formato, listas y código', () => {
    expect(html('**a** _b_\n- c')).toBe(
      '<p><strong>a</strong> <em>b</em></p>\n<ul>\n<li>c</li>\n</ul>',
    );
    expect(html('`#no https://a.example`')).toBe(
      '<p><code>#no https://a.example</code></p>',
    );
  });

  it('enlaza etiquetas y direcciones, salvo dentro de otro enlace', () => {
    expect(html('#Hola https://a.example')).toContain('href="/etiquetas/hola"');
    const linked = html('[#uno https://b.example](https://a.example)');
    expect(linked.match(/<a /g)).toHaveLength(1);
  });

  it('no deja pasar HTML, imágenes ni direcciones peligrosas', () => {
    expect(html('<img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(html('![x](https://a.example/x.png)')).not.toContain('<img');
    expect(html('[x](javascript:alert(1))')).not.toContain('href="javascript');
    expect(html('[x](https://a.example/"><script>)')).not.toContain('<script');
  });

  it('solo admite títulos en las páginas propias, un nivel por debajo', () => {
    expect(pageHtml('## Hola', links)).toBe('<h3>Hola</h3>');
    expect(html('## Hola')).toBe('<p>## Hola</p>');
  });

  it('el texto plano no interpreta nada', () => {
    expect(postHtml('**a**', 'plain', links)).toBe('<p>**a**</p>');
  });
});
