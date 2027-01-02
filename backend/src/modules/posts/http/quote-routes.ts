import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function quoteRoutes(deps: {
  /** Retira el permiso a una publicación ajena que cita una nuestra. */
  revoke: (remotePostId: string) => Promise<void>;
  requireSession: onRequestAsyncHookHandler;
}): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.delete('/remote-posts/:id/quote', async (request, reply) => {
      const { id } = parseInput(paramsSchema, request.params);
      await deps.revoke(id);
      return reply.code(204).send();
    });
  };
}
