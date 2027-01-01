import { describe, expect, it } from 'vitest';
import { type Filter, filterMatcher, readableText } from './filter.ts';

const filter = (phrase: string, action: Filter['action'] = 'warn'): Filter => ({
  id: phrase,
  phrase,
  action,
});

describe('filtros', () => {
  const match = filterMatcher([
    filter('sol'),
    filter('#fútbol'),
    filter('c++ (y más)', 'hide'),
  ]);

  it('busca palabras y frases enteras, sin distinguir mayúsculas', () => {
    expect(match(['Hace SOL.'])?.phrase).toBe('sol');
    expect(match(['Qué soledad, girasol'])).toBeNull();
    expect(match(['uso C++ (y   más)'])?.phrase).toBe('c++ (y más)');
  });

  it('lee las etiquetas como se ven y prefiere el filtro que oculta', () => {
    const html = '<p>sol<br>hoy <a href="x">#<span>Fútbol</span></a></p>';
    expect(match([readableText(html)])?.phrase).toBe('sol');
    expect(match([readableText(html.replace('sol', 'luna'))])?.phrase).toBe('#fútbol');
    expect(match(['sol y c++ (y más)'])?.action).toBe('hide');
  });
});
