import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { pushUseCases } from '../application/push.ts';

const endpoint = z.url({ protocol: /^https?$/ }).max(2000);
const key = z.string().regex(/^[A-Za-z0-9_-]{10,200}$/);
const text = z.string().min(1).max(200);
const subscribeSchema = z.strictObject({
  endpoint,
  keys: z.strictObject({ p256dh: key, auth: key }),
  texts: z.strictObject({ follow: text, favourite: text, boost: text, mention: text }),
});
const removeSchema = z.strictObject({ endpoint });

export function pushRoutes(
  deps: ReturnType<typeof pushUseCases> & { requireSession: onRequestAsyncHookHandler },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/push/key', async () => ({ publicKey: await deps.publicKey() }));

    app.put('/push/subscription', async (request, reply) => {
      const { keys, ...rest } = parseInput(subscribeSchema, request.body);
      await deps.subscribe({ ...rest, ...keys }, request.sessionKey);
      return reply.code(204).send();
    });

    app.delete('/push/subscription', async (request, reply) => {
      await deps.unsubscribe(parseInput(removeSchema, request.body).endpoint);
      return reply.code(204).send();
    });
  };
}
