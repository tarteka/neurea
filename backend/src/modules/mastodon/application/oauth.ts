import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import {
  isValidRedirectUri,
  matchesChallenge,
  OUT_OF_BAND,
  parseScopes,
  allows,
} from '../domain/oauth.ts';
import type { OAuthApp, OAuthRepository } from '../domain/ports.ts';

const CODE_TTL_MS = 10 * 60_000;
const UNUSED_APP_TTL_MS = 24 * 60 * 60_000;
export const MAX_APPS = 200;
export const MAX_REDIRECT_URIS = 5;

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');

/** Los errores llevan los códigos de OAuth. */
export class OAuthError extends Error {
  override name = 'OAuthError';
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface AuthorizationRequest {
  clientId: string;
  redirectUri: string;
  scope?: string | undefined;
  codeChallenge?: string | undefined;
  codeChallengeMethod?: string | undefined;
}

export function oauthUseCases(deps: { repository: OAuthRepository; now?: () => Date }) {
  const { repository, now = () => new Date() } = deps;

  async function client(clientId: string, clientSecret: string): Promise<OAuthApp> {
    const app = await repository.findApp(clientId);
    const given = Buffer.from(hash(clientSecret));
    if (!app || !timingSafeEqual(given, Buffer.from(app.clientSecretHash))) {
      throw new OAuthError('invalid_client', 'Aplicación o secreto no válidos.');
    }
    return app;
  }

  /** Comprueba lo que pide una aplicación antes de enseñárselo al dueño. */
  async function check(request: AuthorizationRequest) {
    const app = await repository.findApp(request.clientId);
    if (!app || !app.redirectUris.includes(request.redirectUri)) {
      throw new InvalidInputError(
        'La aplicación o su dirección de vuelta no son válidas.',
        'oauth_request',
      );
    }
    const scopes = parseScopes(request.scope);
    if (scopes.some((scope) => !allows(app.scopes, scope))) {
      throw new InvalidInputError('Permiso no admitido.', 'invalid_scope');
    }
    if (request.codeChallenge && request.codeChallengeMethod !== 'S256') {
      throw new InvalidInputError('Solo se admite PKCE con S256.', 'oauth_request');
    }
    return { app, scopes };
  }

  return {
    check,

    async register(input: {
      name: string;
      website: string | null;
      redirectUris: string[];
      scope?: string | undefined;
    }) {
      const { redirectUris } = input;
      if (
        !redirectUris.length ||
        redirectUris.length > MAX_REDIRECT_URIS ||
        !redirectUris.every(isValidRedirectUri)
      ) {
        throw new InvalidInputError(
          'La dirección de vuelta no es válida.',
          'redirect_uri',
        );
      }
      // Registrar es público: lo que nadie autoriza no se acumula.
      await repository.removeUnusedApps(new Date(now().getTime() - UNUSED_APP_TTL_MS));
      // Lleno: se descarta la que lleva más tiempo sin que nadie la autorice.
      // Así, quien registre en bucle no impide entrar a una aplicación de verdad.
      if ((await repository.countApps()) >= MAX_APPS) {
        await repository.removeOldestUnusedApp();
      }
      if ((await repository.countApps()) >= MAX_APPS) {
        throw new InvalidInputError('Demasiadas aplicaciones.', 'too_many_apps');
      }
      const clientSecret = secret();
      const app = await repository.createApp({
        name: input.name,
        website: input.website,
        redirectUris,
        scopes: parseScopes(input.scope),
        clientId: secret(),
        clientSecretHash: hash(clientSecret),
      });
      return { app, clientSecret };
    },

    /** El dueño ha dicho que sí: devuelve el código y a dónde llevarlo. */
    async authorize(
      accountId: string,
      request: AuthorizationRequest & { state?: string | undefined },
    ) {
      const { app, scopes } = await check(request);
      const code = secret();
      await repository.saveCode({
        codeHash: hash(code),
        appId: app.id,
        accountId,
        scopes,
        redirectUri: request.redirectUri,
        codeChallenge: request.codeChallenge ?? null,
        expiresAt: new Date(now().getTime() + CODE_TTL_MS),
      });
      if (request.redirectUri === OUT_OF_BAND) return { code, redirect: null };
      const redirect = new URL(request.redirectUri);
      redirect.searchParams.set('code', code);
      if (request.state) redirect.searchParams.set('state', request.state);
      return { code: null, redirect: redirect.href };
    },

    async token(input: {
      grantType: string;
      clientId: string;
      clientSecret: string;
      code?: string | undefined;
      redirectUri?: string | undefined;
      codeVerifier?: string | undefined;
      scope?: string | undefined;
    }) {
      const app = await client(input.clientId, input.clientSecret);
      let scopes: string[];
      let accountId: string | null = null;
      if (input.grantType === 'client_credentials') {
        scopes = parseScopes(input.scope);
        if (scopes.some((scope) => !allows(app.scopes, scope))) {
          throw new OAuthError('invalid_scope', 'Permiso no admitido.');
        }
      } else if (input.grantType === 'authorization_code') {
        const found = input.code ? await repository.takeCode(hash(input.code)) : null;
        const valid =
          found &&
          found.appId === app.id &&
          found.expiresAt > now() &&
          found.redirectUri === input.redirectUri &&
          (!found.codeChallenge ||
            matchesChallenge(input.codeVerifier ?? '', found.codeChallenge));
        if (!valid) throw new OAuthError('invalid_grant', 'Código no válido o caducado.');
        ({ scopes, accountId } = found);
      } else {
        throw new OAuthError('unsupported_grant_type', 'Tipo de permiso no admitido.');
      }
      const token = secret();
      const createdAt = await repository.saveToken(hash(token), {
        appId: app.id,
        accountId,
        scopes,
      });
      return { token, scopes, createdAt };
    },

    async revoke(clientId: string, clientSecret: string, token: string) {
      const app = await client(clientId, clientSecret);
      await repository.removeToken(hash(token), app.id);
    },

    /** Identifica el token sin guardarlo. */
    key: hash,

    async authenticate(token: string) {
      const grant = await repository.findToken(hash(token), now());
      if (!grant) return null;
      const app = await repository.findAppById(grant.appId);
      return app && { ...grant, app };
    },

    authorized: (accountId: string) => repository.authorized(accountId),
    forget: (accountId: string, appId: string) => repository.revoke(accountId, appId),
  };
}

export type OAuthUseCases = ReturnType<typeof oauthUseCases>;
