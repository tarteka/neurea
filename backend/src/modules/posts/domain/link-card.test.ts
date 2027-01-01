import { describe, expect, it } from 'vitest';
import { firstLink } from './link-card.ts';

describe('primer enlace', () => {
  it('salta menciones y etiquetas', () => {
    const html =
      '<p><a href="https://a.example/@b">@<span>b</span></a> ' +
      '<a href="https://a.example/tags/x">#<span>x</span></a> ' +
      '<a href="https://b.example/?a=1&amp;b=2">uno</a> ' +
      '<a href="https://c.example">dos</a></p>';
    expect(firstLink(html)).toBe('https://b.example/?a=1&b=2');
  });

  it('no hay vista previa sin enlaces externos', () => {
    expect(firstLink('<p><a href="/etiquetas/x">#x</a> hola</p>')).toBeNull();
  });
});
