/** OAuth 2.0 como lo hace Mastodon: lo público y lo que usa nuestra web. */
import type {
  FastifyPluginAsync,
  FastifyRequest,
  onRequestAsyncHookHandler,
} from 'fastify';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import { OAuthError, type OAuthUseCases } from '../application/oauth.ts';
import { acceptForms } from './body.ts';
import { OUT_OF_BAND, SCOPES } from '../domain/oauth.ts';
import type { OAuthApp } from '../domain/ports.ts';

/** Lo que envía una aplicación cabe de sobra; más es abuso, y es público. */
const MAX_FORM_BYTES = 16 * 1024;
const REGISTRATIONS_PER_MINUTE = 30;
const REGISTRATIONS_PER_CLIENT = 5;

/** PostgreSQL no admite el carácter nulo: mejor rechazarlo que fallar. */
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !value.includes('\0'));
const short = text(500);
const appSchema = z.object({
  // Se le enseña al dueño: nada que desordene o disfrace lo que lee.
  client_name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[^\p{Cc}\u202a-\u202e\u2066-\u2069]*$/u),
  redirect_uris: z.union([short, z.array(short).max(10)]),
  scopes: z.string().max(1000).optional(),
  website: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullish()
    .or(z.literal('')),
});
const tokenSchema = z.object({
  grant_type: short,
  client_id: short.optional(),
  client_secret: short.optional(),
  code: short.optional(),
  redirect_uri: short.optional(),
  code_verifier: short.optional(),
  scope: z.string().max(1000).optional(),
});
const revokeSchema = z.object({
  client_id: short.optional(),
  client_secret: short.optional(),
  token: short,
});
const authorizeSchema = z.object({
  response_type: z.literal('code'),
  client_id: short,
  redirect_uri: short,
  scope: z.string().max(1000).optional(),
  state: z.string().max(1000).optional(),
  code_challenge: short.optional(),
  code_challenge_method: short.optional(),
});

const toRequest = (input: z.infer<typeof authorizeSchema>) => ({
  clientId: input.client_id,
  redirectUri: input.redirect_uri,
  scope: input.scope,
  state: input.state,
  codeChallenge: input.code_challenge,
  codeChallengeMethod: input.code_challenge_method,
});

/** El secreto puede venir en el cuerpo o como autenticación básica. */
function credentials(
  request: FastifyRequest,
  body: { client_id?: string | undefined; client_secret?: string | undefined },
) {
  const basic = /^Basic ([A-Za-z0-9+/=]+)$/.exec(request.headers.authorization ?? '');
  const [id, ...rest] = basic
    ? Buffer.from(basic[1]!, 'base64').toString().split(':')
    : [body.client_id ?? '', body.client_secret ?? ''];
  return { clientId: id ?? '', clientSecret: rest.join(':') };
}

const applicationView = (app: OAuthApp) => ({
  id: app.id,
  name: app.name,
  website: app.website,
  scopes: app.scopes,
  redirect_uri: app.redirectUris.join('\n'),
  redirect_uris: app.redirectUris,
});

export function oauthPublicRoutes(deps: {
  oauth: OAuthUseCases;
  origin: string;
  /** La clave con la que se firman los avisos push. */
  vapidKey(): Promise<string>;
  now?: () => number;
}): FastifyPluginAsync {
  const { oauth, origin, now = Date.now } = deps;
  return async (app) => {
    acceptForms(app, MAX_FORM_BYTES);
    const small = { bodyLimit: MAX_FORM_BYTES };

    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof OAuthError) {
        const status = error.code === 'invalid_client' ? 401 : 400;
        return reply
          .code(status)
          .send({ error: error.code, error_description: error.message });
      }
      if (error instanceof InvalidInputError) {
        return reply.code(422).send({ error: error.message });
      }
      throw error;
    });

    const clients = new Map<string, number>();
    let registered = 0;
    let resetsAt = 0;
    app.post('/api/v1/apps', small, async (request, reply) => {
      // Es público y escribe en la base de datos: límite por dirección y global.
      if (now() >= resetsAt) {
        clients.clear();
        registered = 0;
        resetsAt = now() + 60_000;
      }
      const used = (clients.get(request.ip) ?? 0) + 1;
      clients.set(request.ip, used);
      // Quien ya pasó su límite no gasta el de los demás.
      if (used <= REGISTRATIONS_PER_CLIENT) registered += 1;
      if (used > REGISTRATIONS_PER_CLIENT || registered > REGISTRATIONS_PER_MINUTE) {
        return reply.code(429).send({ error: 'too_many_requests' });
      }
      const input = parseInput(appSchema, request.body);
      const uris = [input.redirect_uris].flat().flatMap((uri) => uri.split(/\s+/));
      const { app: created, clientSecret } = await oauth.register({
        name: input.client_name,
        website: input.website || null,
        redirectUris: uris.filter(Boolean),
        scope: input.scopes,
      });
      reply.header('cache-control', 'no-store');
      return {
        ...applicationView(created),
        vapid_key: await deps.vapidKey(),
        client_id: created.clientId,
        client_secret: clientSecret,
        client_secret_expires_at: 0,
      };
    });

    app.get('/api/v1/apps/verify_credentials', async (request, reply) => {
      const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
      const grant = token ? await oauth.authenticate(token) : null;
      if (!grant) {
        return reply.code(401).send({ error: 'The access token is invalid' });
      }
      return { ...applicationView(grant.app), vapid_key: await deps.vapidKey() };
    });

    app.post('/oauth/token', small, async (request, reply) => {
      const input = parseInput(tokenSchema, request.body);
      const { token, scopes, createdAt } = await oauth.token({
        grantType: input.grant_type,
        ...credentials(request, input),
        code: input.code,
        redirectUri: input.redirect_uri,
        codeVerifier: input.code_verifier,
        scope: input.scope,
      });
      reply.header('cache-control', 'no-store');
      return {
        access_token: token,
        token_type: 'Bearer',
        scope: scopes.join(' '),
        created_at: Math.floor(createdAt.getTime() / 1000),
      };
    });

    app.post('/oauth/revoke', small, async (request) => {
      const input = parseInput(revokeSchema, request.body);
      const { clientId, clientSecret } = credentials(request, input);
      await oauth.revoke(clientId, clientSecret, input.token);
      return {};
    });

    app.get('/.well-known/oauth-authorization-server', async () => ({
      issuer: `${origin}/`,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      revocation_endpoint: `${origin}/oauth/revoke`,
      app_registration_endpoint: `${origin}/api/v1/apps`,
      scopes_supported: SCOPES,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'client_credentials'],
      token_endpoint_auth_methods_supported: [
        'client_secret_basic',
        'client_secret_post',
      ],
      code_challenge_methods_supported: ['S256'],
    }));
  };
}

/** Lo que usa nuestra web, con la sesión del dueño. */
export function oauthSessionRoutes(deps: {
  oauth: OAuthUseCases;
  requireSession: onRequestAsyncHookHandler;
}): FastifyPluginAsync {
  const { oauth } = deps;
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/oauth/authorize', async (request) => {
      const input = parseInput(authorizeSchema, request.query);
      const { app: client, scopes } = await oauth.check(toRequest(input));
      return {
        name: client.name,
        website: client.website,
        scopes,
        // Normalizada: un dominio con letras parecidas se ve como lo que es.
        redirectUri:
          input.redirect_uri === OUT_OF_BAND
            ? input.redirect_uri
            : new URL(input.redirect_uri).href,
      };
    });

    app.post('/oauth/authorize', async (request) => {
      const input = parseInput(authorizeSchema, request.body);
      return oauth.authorize(request.accountId, toRequest(input));
    });

    app.get('/oauth/apps', async (request) => ({
      items: await oauth.authorized(request.accountId),
    }));

    app.delete('/oauth/apps/:id', async (request, reply) => {
      const { id } = parseInput(z.object({ id: z.uuid() }), request.params);
      const known = await oauth.authorized(request.accountId);
      if (!known.some((item) => item.id === id)) throw new NotFoundError('No existe.');
      await oauth.forget(request.accountId, id);
      return reply.code(204).send();
    });
  };
}
