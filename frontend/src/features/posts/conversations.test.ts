import { describe, expect, it } from 'vitest';
import type { Entry } from './api';
import { conversations } from './conversations';

const from = (id: string, handle: string) =>
  ({ id, postId: id, author: { handle } }) as unknown as Entry;
const mine = (id: string, handle: string) =>
  ({ id, mentions: [{ handle }] }) as unknown as Entry;

describe('conversaciones', () => {
  it('junta lo de cada persona, en orden de lectura', () => {
    const found = conversations([
      from('4', 'bob@b.example'),
      from('3', 'eva@e.example'),
      mine('2', 'bob@b.example'),
      from('1', 'bob@b.example'),
    ]);
    expect(found.map((c) => c.key)).toEqual(['bob@b.example', 'eva@e.example']);
    expect(found[0]!.messages.map((m) => m.id)).toEqual(['1', '2', '4']);
    expect(found[0]!.last.id).toBe('4');
  });
});
