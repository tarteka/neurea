import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import { parseSearchQuery } from './search-query.ts';

describe('parseSearchQuery', () => {
  it.each(['@Ana@Social.Example', 'Ana@social.example', '  @Ana@social.example '])(
    'entiende %s',
    (input) => {
      expect(parseSearchQuery(input)).toEqual({ handle: '@Ana@social.example' });
    },
  );

  it('entiende una URL', () => {
    expect(parseSearchQuery('https://a.example/@ana')).toEqual({
      url: new URL('https://a.example/@ana'),
    });
  });

  it.each(['', 'ana', '@ana', '@ana@localhost', 'ftp://a.example', '@a b@c.example'])(
    'rechaza %j',
    (input) => {
      expect(() => parseSearchQuery(input)).toThrow(InvalidInputError);
    },
  );
});
