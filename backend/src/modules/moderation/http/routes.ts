import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { reportUseCases } from '../application/reports.ts';
import type { moderationUseCases } from '../application/moderation.ts';
import type { restrictionUseCases } from '../application/restrictions.ts';

const bodySchema = z.union([
  z.strictObject({ domain: z.string().min(1).max(253) }),
  z.strictObject({ accountId: z.uuid() }),
]);
const paramsSchema = z.object({ id: z.uuid() });
const domainSchema = z.object({ domain: z.string().min(1).max(253) });
const reasonSchema = z.strictObject({ reason: z.string().max(500) });
const reportSchema = z.strictObject({ comment: z.string().max(1000) });
const measuresSchema = z.strictObject({
  blocked: z.boolean(),
  silenced: z.boolean(),
  sensitive: z.boolean(),
  rejectMedia: z.boolean(),
});

export function moderationRoutes(
  deps: ReturnType<typeof moderationUseCases> & {
    requireSession: onRequestAsyncHookHandler;
    restrictions: ReturnType<typeof restrictionUseCases>;
    reports: ReturnType<typeof reportUseCases>;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/moderation', () => deps.restrictions.overview());
    app.get('/moderation/accounts/:id', (request) =>
      deps.restrictions.account(parseInput(paramsSchema, request.params).id),
    );
    app.put('/moderation/accounts/:id', async (request, reply) => {
      const { id } = parseInput(paramsSchema, request.params);
      await deps.restrictions.setAccount(id, parseInput(measuresSchema, request.body));
      return reply.code(204).send();
    });
    app.post('/moderation/accounts/:id/report', async (request, reply) => {
      const { id } = parseInput(paramsSchema, request.params);
      const { comment } = parseInput(reportSchema, request.body);
      await deps.reports.report(id, comment);
      return reply.code(204).send();
    });
    app.put('/moderation/domains/:domain', async (request, reply) => {
      const { domain } = parseInput(domainSchema, request.params);
      await deps.restrictions.setDomain(domain, parseInput(measuresSchema, request.body));
      return reply.code(204).send();
    });

    app.put('/moderation/domains/:domain/reason', async (request, reply) => {
      const { domain } = parseInput(domainSchema, request.params);
      const { reason } = parseInput(reasonSchema, request.body);
      await deps.restrictions.setReason(domain, reason);
      return reply.code(204).send();
    });

    app.get('/blocks', async () => ({ items: await deps.list() }));

    app.post('/blocks', async (request, reply) => {
      const body = parseInput(bodySchema, request.body);
      const block =
        'domain' in body
          ? await deps.blockDomain(body.domain)
          : await deps.blockAccount(body.accountId);
      return reply.code(201).send(block);
    });

    app.delete('/blocks/:id', async (request, reply) => {
      await deps.unblock(parseInput(paramsSchema, request.params).id);
      return reply.code(204).send();
    });
  };
}
