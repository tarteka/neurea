import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { relayUseCases } from '../application/relays.ts';
import type { Relay } from '../domain/relay.ts';

const bodySchema = z.strictObject({ inboxUrl: z.string().min(1).max(500) });
const paramsSchema = z.object({ id: z.uuid() });

const present = ({ id, inboxUri, state }: Relay) => ({ id, inboxUrl: inboxUri, state });

export function relayRoutes(
  deps: ReturnType<typeof relayUseCases> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/relays', async () => ({ items: (await deps.list()).map(present) }));

    app.post('/relays', async (request, reply) => {
      const { inboxUrl } = parseInput(bodySchema, request.body);
      return reply.code(201).send(present(await deps.add(inboxUrl)));
    });

    app.delete('/relays/:id', async (request, reply) => {
      await deps.remove(parseInput(paramsSchema, request.params).id);
      return reply.code(204).send();
    });
  };
}
