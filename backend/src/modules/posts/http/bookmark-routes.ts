import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { bookmarkUseCases } from '../application/bookmarks.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function bookmarkRoutes(
  deps: ReturnType<typeof bookmarkUseCases> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    for (const [path, kind] of [
      ['posts', 'local'],
      ['remote-posts', 'remote'],
    ] as const) {
      for (const [method, active] of [
        ['PUT', true],
        ['DELETE', false],
      ] as const) {
        app.route({
          method,
          url: `/${path}/:id/bookmark`,
          handler: async (request, reply) => {
            const { id } = parseInput(paramsSchema, request.params);
            await deps.set({ kind, id }, active);
            return reply.code(204).send();
          },
        });
      }
    }
  };
}
