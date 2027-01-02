import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { pinUseCases } from '../application/pins.ts';
import type { Post } from '../domain/post.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function pinRoutes(
  deps: ReturnType<typeof pinUseCases> & {
    present: (posts: Post[]) => Promise<object[]>;
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/pins', async () => ({ items: await deps.present(await deps.list()) }));

    app.get('/posts/:id/pin', async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      return { pinned: await deps.has(id) };
    });

    for (const [method, pinned] of [
      ['PUT', true],
      ['DELETE', false],
    ] as const) {
      app.route({
        method,
        url: '/posts/:id/pin',
        handler: async (request, reply) => {
          const { id } = parseInput(paramsSchema, request.params);
          await deps.set(request.accountId, id, pinned);
          return reply.code(204).send();
        },
      });
    }
  };
}
