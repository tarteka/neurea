import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import type { PageCursor } from '../../../shared/domain/cursor.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { mergedTimeline } from '../application/timeline.ts';

/** Cada elemento sabe presentarse según de qué fuente venga. */
export type TimelineEntry = PageCursor & { present: () => object };

export interface TimelineRoutesDependencies {
  /** Todo lo propio y lo de las cuentas seguidas. */
  home: () => Promise<ReturnType<typeof mergedTimeline<TimelineEntry>>>;
  /** Las publicaciones de una cuenta remota. */
  account: (id: string) => Promise<ReturnType<typeof mergedTimeline<TimelineEntry>>>;
  messages: () => Promise<ReturnType<typeof mergedTimeline<TimelineEntry>>>;
  bookmarks: () => Promise<ReturnType<typeof mergedTimeline<TimelineEntry>>>;
  favourites: () => Promise<ReturnType<typeof mergedTimeline<TimelineEntry>>>;
  /** Todo lo público que conoce la instancia. */
  federated: () => Promise<ReturnType<typeof mergedTimeline<TimelineEntry>>>;
  requireSession: onRequestAsyncHookHandler;
}

const querySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const paramsSchema = z.object({ id: z.uuid() });

export function timelineRoutes(deps: TimelineRoutesDependencies): FastifyPluginAsync {
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    const respond = async (
      query: unknown,
      timeline: ReturnType<typeof mergedTimeline<TimelineEntry>>,
    ) => {
      const { cursor, limit } = parseInput(querySchema, query);
      const page = await timeline(limit, cursor);
      return {
        items: page.items.map((entry) => entry.present()),
        nextCursor: page.nextCursor,
      };
    };

    app.get('/timeline', async (request) => respond(request.query, await deps.home()));

    app.get('/timeline/federated', async (request) =>
      respond(request.query, await deps.federated()),
    );

    app.get('/bookmarks', async (request) =>
      respond(request.query, await deps.bookmarks()),
    );

    app.get('/favourites', async (request) =>
      respond(request.query, await deps.favourites()),
    );

    app.get('/messages', async (request) =>
      respond(request.query, await deps.messages()),
    );

    app.get('/accounts/:id/posts', async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      return respond(request.query, await deps.account(id));
    });
  };
}
