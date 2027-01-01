import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function refreshRoutes(deps: {
  /** La publicación ajena, vuelta a pedir a su servidor. */
  refresh: (id: string) => Promise<object>;
  requireSession: onRequestAsyncHookHandler;
}): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.post('/remote-posts/:id/refresh', async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      return deps.refresh(id);
    });
  };
}
