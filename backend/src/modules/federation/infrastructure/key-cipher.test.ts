import { describe, expect, it } from 'vitest';
import { keyCipher } from './key-cipher.ts';

const cipher = keyCipher('11'.repeat(32));

describe('keyCipher', () => {
  it('descifra lo que cifró y no repite el resultado', () => {
    const first = cipher.encrypt('secreto', 'fila');
    expect(first).not.toContain('secreto');
    expect(cipher.encrypt('secreto', 'fila')).not.toBe(first);
    expect(cipher.decrypt(first, 'fila')).toBe('secreto');
  });

  it('falla con otra clave, otra fila o datos alterados', () => {
    const value = cipher.encrypt('secreto', 'fila');
    expect(() => keyCipher('22'.repeat(32)).decrypt(value, 'fila')).toThrow();
    expect(() => cipher.decrypt(value, 'otra')).toThrow();
    expect(() => cipher.decrypt(`${value.slice(0, -4)}AAAA`, 'fila')).toThrow();
  });
});
