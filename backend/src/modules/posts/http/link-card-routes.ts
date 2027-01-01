import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { LinkCardUseCases } from '../application/link-cards.ts';

const paramsSchema = z.object({ id: z.uuid() });

export function linkCardRoutes(deps: {
  cards: LinkCardUseCases;
  requireSession: onRequestAsyncHookHandler;
}): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/link-cards/:id/image',
      { onRequest: deps.requireSession },
      async (request, reply) => {
        const { id } = parseInput(paramsSchema, request.params);
        const image = await deps.cards.image(id);
        if (!image) return reply.code(404).send({ error: 'not_found' });
        return reply
          .header('cache-control', 'private, max-age=86400')
          .type('image/webp')
          .send(Buffer.from(image));
      },
    );
  };
}
