import { getLogger } from '@logtape/logtape';
import type { FastifyPluginAsync } from 'fastify';

const logger = getLogger(['neurea', 'health']);

export type ReadinessCheck = () => Promise<unknown>;

export function healthRoutes(
  checkReadiness: ReadinessCheck,
  timeoutMs = 2000,
): FastifyPluginAsync {
  return async (app) => {
    app.get('/live', async () => ({ status: 'ok' }));
    app.get('/ready', async (_request, reply) => {
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          checkReadiness(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
          }),
        ]);
        return { status: 'ok' };
      } catch (error) {
        logger.error('La base de datos no responde: {error}', { error });
        return reply.code(503).send({ status: 'unavailable' });
      } finally {
        clearTimeout(timer);
      }
    });
  };
}
