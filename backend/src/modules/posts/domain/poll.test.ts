import { describe, expect, it } from 'vitest';
import { isClosed, newPoll } from './poll.ts';

const now = new Date('2026-01-01T00:00:00Z');

describe('encuestas', () => {
  it('limpia las opciones y calcula el cierre', () => {
    const poll = newPoll({ options: [' sí ', 'no', ''], expiresIn: 3600 }, now);
    expect(poll).toEqual({
      options: ['sí', 'no'],
      multiple: false,
      expiresAt: '2026-01-01T01:00:00.000Z',
    });
    expect(isClosed(poll, now)).toBe(false);
    expect(isClosed(poll, new Date('2026-01-01T01:00:00Z'))).toBe(true);
  });

  it('rechaza menos de dos opciones, repetidas o una duración fuera de rango', () => {
    expect(() => newPoll({ options: ['a'], expiresIn: 3600 })).toThrow('opciones');
    expect(() => newPoll({ options: ['a', 'a'], expiresIn: 3600 })).toThrow('opciones');
    expect(() => newPoll({ options: ['a', 'b'], expiresIn: 10 })).toThrow('duración');
  });
});
