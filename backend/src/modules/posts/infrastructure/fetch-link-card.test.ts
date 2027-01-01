import { describe, expect, it } from 'vitest';
import { readMetadata } from './fetch-link-card.ts';

describe('metadatos de una página', () => {
  it('prefiere Open Graph y limpia lo que llega', () => {
    const found = readMetadata(`<title>Otro</title>
      <meta property="og:title" content="Uno &amp; dos &lt;b&gt;">
      <meta content='Con
        salto' name="description">
      <meta property="og:image" content="/foto.png?a=1&amp;b=2">`);
    expect(found).toEqual({
      title: 'Uno & dos <b>',
      description: 'Con salto',
      image: '/foto.png?a=1&b=2',
    });
  });

  it('se conforma con el título', () => {
    expect(readMetadata('<TITLE>Hola</TITLE>').title).toBe('Hola');
  });
});
