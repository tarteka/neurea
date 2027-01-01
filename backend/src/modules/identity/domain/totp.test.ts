import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, matchTotp, totpCode } from './totp.ts';

// Vectores del apéndice B de la RFC 6238 (SHA-1), recortados a seis cifras.
const secret = base32Encode(Buffer.from('12345678901234567890'));
const at = (seconds: number) => new Date(seconds * 1000);

describe('totp', () => {
  it('codifica y descodifica en base32', () => {
    expect(secret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
  });

  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('genera el código del segundo %i', (seconds, code) => {
    expect(totpCode(secret, Math.floor(seconds / 30))).toBe(code);
  });

  it('acepta un intervalo de desfase, no dos', () => {
    expect(matchTotp(secret, '287082', at(59 + 30))).toBe(1);
    expect(matchTotp(secret, '287082', at(59 + 60))).toBeNull();
    expect(matchTotp(secret, '28708', at(59))).toBeNull();
  });
});
