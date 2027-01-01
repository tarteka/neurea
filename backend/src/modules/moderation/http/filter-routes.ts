import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { filterUseCases } from '../application/filters.ts';
import { FILTER_ACTIONS } from '../domain/filter.ts';

const bodySchema = z.strictObject({
  phrase: z.string().max(500),
  action: z.enum(FILTER_ACTIONS),
});
const paramsSchema = z.object({ id: z.uuid() });

export function filterRoutes(
  deps: ReturnType<typeof filterUseCases> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/filters', async () => ({ items: await deps.list() }));

    app.post('/filters', async (request) => {
      const { phrase, action } = parseInput(bodySchema, request.body);
      return { items: await deps.save(phrase, action) };
    });

    app.delete('/filters/:id', async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      return { items: await deps.remove(id) };
    });
  };
}
