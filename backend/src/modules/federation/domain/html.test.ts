import { describe, expect, it } from 'vitest';
import { textToHtml } from './html.ts';

describe('textToHtml', () => {
  it('escapa el HTML y conserva párrafos y saltos', () => {
    expect(textToHtml('<script>"a" & \'b\'\nc\n\nd')).toBe(
      '<p>&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;<br>c</p><p>d</p>',
    );
  });

  it('no genera nada para un texto vacío', () => {
    expect(textToHtml('')).toBe('');
  });
});

describe('enlaces y menciones', () => {
  it('enlaza las URL sin la puntuación final', () => {
    const html = textToHtml('Mira https://a.example/x?b=1&c=2.');
    expect(html).toContain('href="https://a.example/x?b=1&amp;c=2"');
    expect(html.endsWith('</a>.</p>')).toBe(true);
  });

  it('no deja salir del atributo', () => {
    const html = textToHtml('https://a.example/"><script>');
    expect(html).not.toContain('<script>');
  });

  it('enlaza solo las menciones resueltas', () => {
    const html = textToHtml('@ana@a.example y @nadie@b.example', {
      mentions: [
        {
          handle: 'Ana@a.example',
          actorUri: 'https://a.example/users/ana',
          url: 'https://a.example/@ana',
        },
      ],
    });
    expect(html).toContain(
      '<a href="https://a.example/@ana" class="u-url mention">@<span>ana</span></a>',
    );
    expect(html).toContain('@nadie@b.example');
  });
});

describe('etiquetas', () => {
  it('las enlaza a la página de la instancia', () => {
    expect(textToHtml('#Canción', { tagBase: 'https://s.example/etiquetas/' })).toContain(
      'href="https://s.example/etiquetas/canci%C3%B3n" class="mention hashtag" rel="tag">#<span>Canción</span></a>',
    );
  });

  it('no toca el ancla de una URL', () => {
    const html = textToHtml('https://a.example/#x', {
      tagBase: 'https://s.example/etiquetas/',
    });
    expect(html).not.toContain('hashtag');
  });
});
