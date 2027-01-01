import { randomUUID } from 'node:crypto';
import helmet from '@fastify/helmet';
import { getLogger } from '@logtape/logtape';
import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import { GoneError, InvalidInputError, NotFoundError } from './shared/domain/errors.ts';
import { healthRoutes, type ReadinessCheck } from './shared/http/health.ts';
import { inboundLimits } from './shared/http/inbound-limits.ts';
import { sameOrigin } from './shared/http/same-origin.ts';

const logger = getLogger(['neurea', 'http']);

export const MAX_BODY_BYTES = 1024 * 1024;

export interface AppDependencies {
  production: boolean;
  appOrigin: string;
  checkReadiness: ReadinessCheck;
  /** Direcciones del proxy propio; solo de ellas se acepta X-Forwarded-For. */
  trustProxy?: string | undefined;
  apiRoutes?: FastifyPluginAsync;
  /** OAuth y la API de Mastodon: usan token, no cookies, y no exigen `Origin`. */
  clientRoutes?: FastifyPluginAsync;
  federationRoutes?: (app: FastifyInstance) => Promise<void>;
}

export async function createApp(deps: AppDependencies) {
  const { production, appOrigin, checkReadiness, apiRoutes, federationRoutes } = deps;
  const app = Fastify({
    // Los logs los escribe LogTape (abajo), igual que Fedify.
    logger: false,
    bodyLimit: MAX_BODY_BYTES,
    requestTimeout: 30_000,
    handlerTimeout: 15_000,
    trustProxy: deps.trustProxy ?? false,
    genReqId: () => randomUUID(),
  });
  app.server.headersTimeout = 10_000;

  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });
  app.addHook('onResponse', async (request, reply) => {
    // Solo la ruta: la consulta puede contener datos sensibles.
    logger.info('{method} {path} {status} {ms} ms [{id}]', {
      method: request.method,
      path: request.url.split('?')[0],
      status: reply.statusCode,
      ms: Math.round(reply.elapsedTime),
      id: request.id,
    });
  });

  await app.register(helmet, {
    strictTransportSecurity: production,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
  });

  // Antes de Fedify, que lee el cuerpo del inbox por su cuenta.
  app.addHook('onRequest', inboundLimits());
  if (federationRoutes) await federationRoutes(app);

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: 'not_found' }),
  );
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof InvalidInputError) {
      const { message, code, values } = error;
      return reply.code(400).send({ error: 'invalid_input', message, code, values });
    }
    if (error instanceof NotFoundError) {
      return reply.code(404).send({ error: 'not_found' });
    }
    if (error instanceof GoneError) return reply.code(410).send({ error: 'gone' });
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 413) return reply.code(413).send({ error: 'payload_too_large' });
    if (status >= 400 && status < 500) {
      return reply.code(status).send({ error: 'bad_request' });
    }
    logger.error('Error no controlado [{id}]: {error}', { id: request.id, error });
    return reply.code(500).send({ error: 'internal_error' });
  });

  if (deps.clientRoutes) await app.register(deps.clientRoutes);

  // Todo lo que cuelga de /api hereda la comprobación de origen. Se aplica por
  // encapsulación y no comparando la URL, que puede venir codificada.
  await app.register(
    async (api) => {
      api.addHook('onRequest', sameOrigin(appOrigin));
      // La API solo admite JSON (y la imagen del avatar en su propia ruta).
      api.removeContentTypeParser('text/plain');
      await api.register(healthRoutes(checkReadiness), { prefix: '/health' });
      if (apiRoutes) await api.register(apiRoutes);
    },
    { prefix: '/api' },
  );

  return app;
}
