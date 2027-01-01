import type { FastifyReply, FastifyRequest } from 'fastify';

export const MAX_INBOX_BYTES = 256 * 1024;
export const INBOX_REQUESTS_PER_MINUTE = 300;

/**
 * Límites para lo que no pasa por las rutas de Fastify (el inbox lo lee Fedify, así
 * que `bodyLimit` no le afecta).
 */
export function inboundLimits(now: () => number = Date.now) {
  const clients = new Map<string, number>();
  let resetsAt = 0;

  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.method !== 'POST' || request.routeOptions.url?.startsWith('/api/')) {
      return undefined;
    }
    if (now() >= resetsAt) {
      clients.clear();
      resetsAt = now() + 60_000;
    }
    const used = (clients.get(request.ip) ?? 0) + 1;
    clients.set(request.ip, used);
    // El cuerpo no se lee: la conexión no puede reutilizarse.
    const reject = (code: number, error: string) =>
      reply.code(code).header('connection', 'close').send({ error });
    if (used > INBOX_REQUESTS_PER_MINUTE) {
      reply.header('retry-after', 60);
      return reject(429, 'too_many_requests');
    }
    // Sin Content-Length no se puede acotar el cuerpo antes de leerlo.
    const length = request.headers['content-length'];
    if (length === undefined) {
      return reject(411, 'length_required');
    }
    if (Number(length) > MAX_INBOX_BYTES) {
      return reject(413, 'payload_too_large');
    }
    return undefined;
  };
}
