import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import { type Block, matchesBlock, parseDomain } from './block.ts';

const block = (kind: Block['kind'], value: string): Block => ({
  id: '1',
  kind,
  value,
  label: value,
  createdAt: new Date(),
});

describe('matchesBlock', () => {
  const blocks = [
    block('domain', 'malo.example'),
    block('account', 'https://a.example/users/x'),
  ];

  it.each([
    'https://malo.example/users/a',
    'https://sub.MALO.example:8443/x',
    'https://a.example/users/x',
  ])('bloquea %s', (uri) => {
    expect(matchesBlock(blocks, uri)).toBe(true);
  });

  it.each(['https://nomalo.example/a', 'https://a.example/users/y', 'no es una url'])(
    'deja pasar %s',
    (uri) => {
      expect(matchesBlock(blocks, uri)).toBe(false);
    },
  );
});

describe('parseDomain', () => {
  it('normaliza el dominio', () => {
    expect(parseDomain(' Malo.Example ')).toBe('malo.example');
  });

  it.each(['https://a.example', 'a.example/x', 'localhost', '', 'u@a.example'])(
    'rechaza %j',
    (input) => {
      expect(() => parseDomain(input)).toThrow(InvalidInputError);
    },
  );
});
