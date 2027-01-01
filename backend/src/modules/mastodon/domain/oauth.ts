import { createHash } from 'node:crypto';
import { InvalidInputError } from '../../../shared/domain/errors.ts';

export const OUT_OF_BAND = 'urn:ietf:wg:oauth:2.0:oob';

const RESOURCES = {
  read: [
    'accounts',
    'blocks',
    'bookmarks',
    'favourites',
    'filters',
    'follows',
    'lists',
    'mutes',
    'notifications',
    'search',
    'statuses',
  ],
  write: [
    'accounts',
    'blocks',
    'bookmarks',
    'conversations',
    'favourites',
    'filters',
    'follows',
    'lists',
    'media',
    'mutes',
    'notifications',
    'reports',
    'statuses',
  ],
};

export const SCOPES: string[] = [
  'read',
  'write',
  'follow',
  'push',
  'profile',
  ...RESOURCES.read.map((name) => `read:${name}`),
  ...RESOURCES.write.map((name) => `write:${name}`),
];

/** `follow` es el nombre antiguo de leer y cambiar relaciones. */
const FOLLOW = ['follows', 'blocks', 'mutes'];

export function parseScopes(input: string | undefined): string[] {
  const scopes = [...new Set((input ?? '').split(/[\s+]+/).filter(Boolean))];
  if (!scopes.length) return ['read'];
  if (scopes.some((scope) => !SCOPES.includes(scope))) {
    throw new InvalidInputError('Permiso no admitido.', 'invalid_scope');
  }
  return scopes;
}

/** ¿Lo concedido alcanza para `needed`? */
export function allows(granted: string[], needed: string): boolean {
  if (granted.includes(needed)) return true;
  const [action, resource] = needed.split(':');
  if (resource && granted.includes(action!)) return true;
  if (resource && FOLLOW.includes(resource) && granted.includes('follow')) return true;
  return needed === 'profile' && allows(granted, 'read:accounts');
}

const FORBIDDEN = ['javascript:', 'data:', 'vbscript:', 'file:', 'blob:', 'about:'];

/**
 * Direcciones de vuelta admitidas: HTTPS, el esquema propio de una aplicación,
 * HTTP solo hacia el propio equipo, o mostrar el código en pantalla.
 */
export function isValidRedirectUri(uri: string): boolean {
  if (uri === OUT_OF_BAND) return true;
  if (uri.length > 500 || !URL.canParse(uri)) return false;
  const { protocol, hostname, hash, username, password } = new URL(uri);
  if (hash || FORBIDDEN.includes(protocol)) return false;
  // `https://app.conocida@otro.sitio/` parece lo que no es.
  if ((protocol === 'https:' || protocol === 'http:') && (username || password)) {
    return false;
  }
  return protocol !== 'http:' || ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

/** PKCE, solo S256. */
export const matchesChallenge = (verifier: string, challenge: string) =>
  createHash('sha256').update(verifier).digest('base64url') === challenge;
