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

    app.post('/notifications/read', async (_request, reply) => {
      await notifications.markAllRead();
      return reply.code(204).send();
    });
  };
}
