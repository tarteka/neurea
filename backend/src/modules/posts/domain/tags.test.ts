import { describe, expect, it } from 'vitest';
import { extractTags } from './tags.ts';

describe('extractTags', () => {
  it('encuentra etiquetas sin repetirlas', () => {
    expect(extractTags('#Canción y (#canción), #web_2.')).toEqual(['canción', 'web_2']);
  });

  it.each(['a#b', '#123', 'https://a.example/x#ancla', '&#39;', '##doble'])(
    'ignora %s',
    (text) => {
      expect(extractTags(text)).toEqual([]);
    },
  );
});
