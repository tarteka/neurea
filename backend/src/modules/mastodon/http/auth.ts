/** Acceso con token. La cookie de la web no cuenta aquí. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { OAuthUseCases } from '../application/oauth.ts';
import { allows } from '../domain/oauth.ts';

export function bearerAuth(oauth: OAuthUseCases) {
  const accounts = new WeakMap<FastifyRequest, { accountId: string; token: string }>();

  /** Exige un token de usuario con ese permiso. */
  const requires =
    (scope: string) => async (request: FastifyRequest, reply: FastifyReply) => {
      const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
      const grant = token ? await oauth.authenticate(token) : null;
      if (!grant) return reply.code(401).send({ error: 'The access token is invalid' });
      if (!grant.accountId) {
        return reply
          .code(422)
          .send({ error: 'This method requires an authenticated user' });
      }
      if (!allows(grant.scopes, scope)) {
        return reply
          .code(403)
          .send({ error: 'This action is outside the authorized scopes' });
      }
      accounts.set(request, { accountId: grant.accountId, token: oauth.key(token!) });
      return undefined;
    };

  return {
    requires,
    accountId: (request: FastifyRequest) => accounts.get(request)!.accountId,
    tokenHash: (request: FastifyRequest) => accounts.get(request)!.token,
  };
}

export type BearerAuth = ReturnType<typeof bearerAuth>;
