import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { threadUseCases } from '../application/threads.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function threadRoutes(
  deps: ReturnType<typeof threadUseCases> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/threads/:id/mute', async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      return { muted: await deps.isMuted(id) };
    });
    app.put('/threads/:id/mute', async (request, reply) => {
      await deps.mute(parseInput(paramsSchema, request.params).id);
      return reply.code(204).send();
    });
    app.delete('/threads/:id/mute', async (request, reply) => {
      await deps.unmute(parseInput(paramsSchema, request.params).id);
      return reply.code(204).send();
    });
  };
}
