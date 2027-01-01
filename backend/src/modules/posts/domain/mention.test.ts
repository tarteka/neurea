import { describe, expect, it } from 'vitest';
import { extractHandles } from './mention.ts';

describe('extractHandles', () => {
  it('encuentra menciones sin repetirlas', () => {
    expect(
      extractHandles('Hola @ana@a.example, (@bob@b.example). @ana@a.example'),
    ).toEqual(['ana@a.example', 'bob@b.example']);
  });

  it.each(['ana@a.example', 'https://a.example/@ana@b.example', '@ana', '@@a@b.c'])(
    'ignora %s',
    (text) => {
      expect(extractHandles(text)).toEqual([]);
    },
  );
});
