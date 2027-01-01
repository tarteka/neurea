import { request } from '../../shared/api/client';

export interface AuthorizationRequest {
  name: string;
  website: string | null;
  scopes: string[];
  redirectUri: string;
}

export interface AuthorizedApp {
  id: string;
  name: string;
  website: string | null;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

export const OUT_OF_BAND = 'urn:ietf:wg:oauth:2.0:oob';

/** `query` es la de la dirección con la que llegó la aplicación. */
export const checkAuthorization = (query: string, signal: AbortSignal) =>
  request<AuthorizationRequest>(`/oauth/authorize${query}`, { signal });
export const authorize = (query: string) =>
  request<{ code: string | null; redirect: string | null }>('/oauth/authorize', {
    method: 'POST',
    body: pick(new URLSearchParams(query)),
  });
export const listApps = (signal: AbortSignal) =>
  request<{ items: AuthorizedApp[] }>('/oauth/apps', { signal });
export const revokeApp = (id: string) =>
  request<void>(`/oauth/apps/${encodeURIComponent(id)}`, { method: 'DELETE' });

const PARAMS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'scope',
  'state',
  'code_challenge',
  'code_challenge_method',
];

/** Las aplicaciones añaden parámetros que el servidor no espera. */
function pick(params: URLSearchParams) {
  return Object.fromEntries(
    PARAMS.flatMap((name) => {
      const value = params.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );
}

export const cleanQuery = (search: string) =>
  `?${new URLSearchParams(pick(new URLSearchParams(search)))}`;

/** Lo que permite cada permiso, agrupado para que se entienda. */
export function permissions(scopes: string[]) {
  const has = (prefix: string) =>
    scopes.some((scope) => scope === prefix || scope.startsWith(`${prefix}:`));
  return [
    has('profile') && !has('read') && ('profile' as const),
    has('read') && ('read' as const),
    (has('write') || has('follow')) && ('write' as const),
    has('push') && ('push' as const),
  ].filter((item) => item !== false);
}
