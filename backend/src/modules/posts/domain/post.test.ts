import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import { normalizeContent, POST_MAX_LENGTH } from './post.ts';

describe('normalizeContent', () => {
  it('recorta y unifica los saltos de línea', () => {
    expect(normalizeContent('  hola\r\nmundo \r\n')).toBe('hola\nmundo');
  });

  it('cuenta caracteres, no unidades UTF-16', () => {
    expect(normalizeContent('😀'.repeat(POST_MAX_LENGTH))).toHaveLength(1000);
  });

  it.each(['', '  \n ', 'a'.repeat(POST_MAX_LENGTH + 1), 'nulo\u0000'])(
    'rechaza %j',
    (value) => {
      expect(() => normalizeContent(value)).toThrow(InvalidInputError);
    },
  );
});
