import { describe, expect, it } from 'vitest';
import { isPublicAddress, safeGet } from './safe-get.ts';

describe('consultas a direcciones ajenas', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '169.254.169.254',
    '192.168.1.1',
    '172.20.0.1',
    '0.0.0.0',
    '::1',
    '::ffff:127.0.0.1',
    'fd00::1',
    'fe80::1',
  ])('no conecta con %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it('admite direcciones públicas', () => {
    expect(isPublicAddress('93.184.215.14')).toBe(true);
    expect(isPublicAddress('2606:4700::1111')).toBe(true);
  });

  it.each([
    'http://example.com/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://localhost/',
    'https://usuario:clave@example.com/',
    'file:///etc/passwd',
  ])('no pide %s', async (url) => {
    expect(await safeGet(url, { accept: 'text/html', maxBytes: 10 })).toBeNull();
  });
});
