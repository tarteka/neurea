import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { reactionUseCases } from '../application/reactions.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function reactionRoutes(
  deps: ReturnType<typeof reactionUseCases> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    for (const kind of ['like', 'boost'] as const) {
      for (const [method, active] of [
        ['PUT', true],
        ['DELETE', false],
      ] as const) {
        app.route({
          method,
          url: `/remote-posts/:id/${kind}`,
          handler: async (request, reply) => {
            const { id } = parseInput(paramsSchema, request.params);
            await deps.set(id, kind, active);
            return reply.code(204).send();
          },
        });
      }
    }
  };
}
