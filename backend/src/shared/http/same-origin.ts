import type { FastifyReply, FastifyRequest } from 'fastify';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** CSRF: las peticiones que modifican deben venir del origen de la instancia. */
export function sameOrigin(origin: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!SAFE_METHODS.has(request.method) && request.headers.origin !== origin) {
      return reply.code(403).send({ error: 'forbidden_origin' });
    }
    return undefined;
  };
}
