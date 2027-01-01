import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { decodeCursor, toPage } from '../../../shared/domain/cursor.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { Notification, NotificationRepository } from '../domain/notification.ts';

export interface NotificationRoutesDependencies {
  notifications: NotificationRepository;
  /** Añade a cada aviso la cuenta y la publicación a las que se refiere. */
  present: (items: Notification[]) => Promise<object[]>;
  requireSession: onRequestAsyncHookHandler;
}

const querySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const paramsSchema = z.object({ id: z.uuid() });

export function notificationRoutes(
  deps: NotificationRoutesDependencies,
): FastifyPluginAsync {
  const { notifications } = deps;
  return async (app) => {
    app.addHook('onRequest', deps.requireSession);

    app.get('/notifications', async (request) => {
      const { cursor, limit } = parseInput(querySchema, request.query);
      const after = cursor ? decodeCursor(cursor) : null;
      const page = toPage(await notifications.list(limit + 1, after), limit);
      return { items: await deps.present(page.items), nextCursor: page.nextCursor };
    });

    app.get('/notifications/unread', async () => ({
      count: await notifications.unreadCount(),
    }));

    // Dejan de verse; los favoritos y republicaciones siguen contando.
    app.delete('/notifications/:id', async (request, reply) => {
      const { id } = parseInput(paramsSchema, request.params);
      await notifications.dismiss(id);
      return reply.code(204).send();
    });

    app.delete('/notifications', async (_request, reply) => {
      await notifications.dismissAll();
      return reply.code(204).send();
    });

    app.post('/notifications/read', async (_request, reply) => {
      await notifications.markAllRead();
      return reply.code(204).send();
    });
  };
}
