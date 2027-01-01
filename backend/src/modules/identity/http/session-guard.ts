import type { FastifyReply, FastifyRequest } from 'fastify';
import type { sessionUseCases } from '../application/sessions.ts';

export function sessionGuard(
  sessions: ReturnType<typeof sessionUseCases>,
  secureCookies: boolean,
) {
  // El prefijo __Host- exige Secure, así que solo se usa con HTTPS.
  const cookie = secureCookies ? '__Host-session' : 'session';
  return {
    cookie,
    cookieOptions: {
      path: '/',
      httpOnly: true,
      secure: secureCookies,
      sameSite: 'lax',
    } as const,
    /** En onRequest: sin sesión no se llega a leer el cuerpo. */
    requireSession: async (request: FastifyRequest, reply: FastifyReply) => {
      const token = request.cookies[cookie];
      const accountId = token ? await sessions.authenticate(token) : null;
      if (!token || !accountId) return reply.code(401).send({ error: 'unauthorized' });
      request.accountId = accountId;
      request.sessionKey = sessions.key(token);
      return undefined;
    },
  };
}

export type SessionGuard = ReturnType<typeof sessionGuard>;

declare module 'fastify' {
  interface FastifyRequest {
    accountId: string;
    sessionKey: string;
  }
}
