import { describe, expect, it } from 'vitest';
import { allows, isValidRedirectUri, matchesChallenge, parseScopes } from './oauth.ts';

describe('permisos', () => {
  it('sin pedir nada, solo lectura; lo desconocido se rechaza', () => {
    expect(parseScopes(undefined)).toEqual(['read']);
    expect(parseScopes('read  write read')).toEqual(['read', 'write']);
    expect(() => parseScopes('admin:read')).toThrow();
  });

  it('lo general incluye lo concreto, no al revés', () => {
    expect(allows(['read'], 'read:statuses')).toBe(true);
    expect(allows(['read'], 'write:statuses')).toBe(false);
    expect(allows(['read:statuses'], 'read')).toBe(false);
    expect(allows(['follow'], 'read:follows')).toBe(true);
    expect(allows(['follow'], 'read:statuses')).toBe(false);
    expect(allows(['read:accounts'], 'profile')).toBe(true);
    expect(allows(['profile'], 'read:accounts')).toBe(false);
  });
});

describe('direcciones de vuelta', () => {
  it.each([
    'urn:ietf:wg:oauth:2.0:oob',
    'https://app.example/callback',
    'oauth2redirect://com.keylesspalace.tusky/',
    'http://127.0.0.1:1234/x',
  ])('admite %s', (uri) => expect(isValidRedirectUri(uri)).toBe(true));

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    'http://app.example/callback',
    'https://app.example/#trozo',
    'https://tusky.app@malo.example/',
    '/relativa',
  ])('rechaza %s', (uri) => expect(isValidRedirectUri(uri)).toBe(false));
});

it('comprueba PKCE con el ejemplo de la RFC 7636', () => {
  const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
  expect(matchesChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', challenge)).toBe(
    true,
  );
  expect(matchesChallenge('otro', challenge)).toBe(false);
});
