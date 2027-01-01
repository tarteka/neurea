import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { pollUseCases } from '../application/polls.ts';

const paramsSchema = z.object({ id: z.uuid() });
const bodySchema = z.strictObject({
  choices: z.array(z.number().int().min(0).max(100)).min(1).max(20),
});

export function pollRoutes(
  deps: Pick<ReturnType<typeof pollUseCases>, 'vote'> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.post('/remote-posts/:id/vote', async (request, reply) => {
      const { id } = parseInput(paramsSchema, request.params);
      const { choices } = parseInput(bodySchema, request.body);
      await deps.vote(id, choices);
      return reply.code(204).send();
    });
  };
}
