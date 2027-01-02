/** Búsqueda, conversaciones, listas y etiquetas seguidas. */
import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { listUseCases } from '../../relationships/application/lists.ts';
import type { followedTagUseCases } from '../application/followed-tags.ts';
import type { mergedTimeline } from '../application/timeline.ts';
import type { TimelineEntry } from './routes.ts';

type Timeline = ReturnType<typeof mergedTimeline<TimelineEntry>>;

export interface DiscoveryRoutesDependencies {
  search: (text: string) => Promise<Timeline>;
  listTimeline: (memberIds: string[]) => Promise<Timeline>;
  /** Con `stored`, sin preguntar a otros servidores. */
  conversation: (id: string, options: { stored: boolean }) => Promise<object>;
  lists: ReturnType<typeof listUseCases>;
  /** Cuentas de una lista, listas para mostrar. */
  members: (accountIds: string[]) => Promise<object[]>;
  tags: ReturnType<typeof followedTagUseCases>;
  requireSession: onRequestAsyncHookHandler;
}

const pageSchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const conversationSchema = z.object({ stored: z.literal('1').optional() });
const searchSchema = pageSchema.extend({ q: z.string().trim().min(2).max(100) });
const idSchema = z.object({ id: z.uuid() });
const memberSchema = z.object({ id: z.uuid(), accountId: z.uuid() });
const listSchema = z.strictObject({ title: z.string().max(200) });
const tagSchema = z.object({ tag: z.string().min(1).max(101) });
const serversSchema = z.strictObject({ servers: z.array(z.string().max(260)).max(10) });

export function discoveryRoutes(deps: DiscoveryRoutesDependencies): FastifyPluginAsync {
  const { lists, tags } = deps;

  const respond = async (
    timeline: Timeline,
    { cursor, limit }: z.infer<typeof pageSchema>,
  ) => {
    const page = await timeline(limit, cursor);
    return {
      items: page.items.map((entry) => entry.present()),
      nextCursor: page.nextCursor,
    };
  };

  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/search/posts', async (request) => {
      const query = parseInput(searchSchema, request.query);
      return respond(await deps.search(query.q), query);
    });

    app.get('/conversations/:id', async (request) => {
      const { stored } = parseInput(conversationSchema, request.query);
      return deps.conversation(parseInput(idSchema, request.params).id, {
        stored: stored !== undefined,
      });
    });

    app.get('/lists', async () => ({ items: await lists.all() }));
    app.post('/lists', async (request, reply) => {
      reply.code(201);
      return lists.create(parseInput(listSchema, request.body).title);
    });
    app.get('/lists/:id', async (request) => {
      const { memberIds, ...list } = await lists.get(
        parseInput(idSchema, request.params).id,
      );
      return { ...list, members: await deps.members(memberIds) };
    });
    app.delete('/lists/:id', async (request, reply) => {
      await lists.remove(parseInput(idSchema, request.params).id);
      return reply.code(204).send();
    });
    app.put('/lists/:id/members/:accountId', async (request, reply) => {
      const { id, accountId } = parseInput(memberSchema, request.params);
      await lists.addMember(id, accountId);
      return reply.code(204).send();
    });
    app.delete('/lists/:id/members/:accountId', async (request, reply) => {
      const { id, accountId } = parseInput(memberSchema, request.params);
      await lists.removeMember(id, accountId);
      return reply.code(204).send();
    });
    app.get('/lists/:id/posts', async (request) => {
      const { id } = parseInput(idSchema, request.params);
      const { memberIds } = await lists.get(id);
      const query = parseInput(pageSchema, request.query);
      return respond(await deps.listTimeline(memberIds), query);
    });

    app.get('/followed-tags', async () => tags.state());
    app.put('/followed-tags/:tag', async (request) =>
      tags.follow(parseInput(tagSchema, request.params).tag),
    );
    app.delete('/followed-tags/:tag', async (request) =>
      tags.unfollow(parseInput(tagSchema, request.params).tag),
    );
    app.put('/tag-servers', async (request) =>
      tags.setServers(parseInput(serversSchema, request.body).servers),
    );
    app.post('/followed-tags/refresh', async () => tags.refresh());
  };
}
