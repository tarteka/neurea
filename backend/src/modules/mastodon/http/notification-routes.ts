/** Avisos, solicitudes de seguimiento y marcadores de lectura. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { NotificationRepository } from '../../notifications/domain/notification.ts';
import { MARKED_TIMELINES, type MarkerRepository } from '../domain/ports.ts';
import type { BearerAuth } from './auth.ts';
import type { ClientSource } from './client-routes.ts';
import { cursorOf, link, page, pageSchema } from './paging.ts';

export interface NotificationActions {
  notifications: Pick<
    NotificationRepository,
    'find' | 'dismiss' | 'dismissAll' | 'unreadCount' | 'markReadUntil'
  >;
  markers: MarkerRepository;
  approveFollower(accountId: string): Promise<void>;
  removeFollower(accountId: string): Promise<void>;
}

const list = (value: unknown) =>
  parseInput(z.array(z.string().max(100)).max(30), [value ?? []].flat());
const uuidSchema = z.object({ id: z.uuid() });

export function notificationRoutes(
  app: FastifyInstance,
  deps: {
    auth: BearerAuth;
    actions: NotificationActions;
    source: ClientSource;
    origin: string;
  },
) {
  const { auth, actions, source, origin } = deps;
  const requires = (scope: string) => ({ onRequest: auth.requires(scope) });
  const read = requires('read:notifications');
  const write = requires('write:notifications');

  app.get('/api/v1/notifications', read, async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const entries = source.notifications({
      types: list(query['types[]'] ?? query.types),
      excluded: list(query['exclude_types[]'] ?? query.exclude_types),
      accountId: typeof query.account_id === 'string' ? query.account_id : undefined,
    });
    const items = await page(entries, parseInput(pageSchema, query));
    link(origin, request, reply, items);
    return source.notificationViews(items);
  });

  app.get('/api/v1/notifications/unread_count', read, async () => ({
    count: await actions.notifications.unreadCount(),
  }));

  async function existing(id: string) {
    const parsed = cursorOf(id);
    const found = await actions.notifications.find(parsed.id);
    if (!found) throw new NotFoundError('No existe el aviso.');
    return found;
  }

  app.get('/api/v1/notifications/:id', read, async (request) => {
    const { id } = parseInput(z.object({ id: z.string().max(100) }), request.params);
    const found = await existing(id);
    const [shown] = await source.notificationViews([{ ...found, present: () => found }]);
    if (!shown) throw new NotFoundError('No existe el aviso.');
    return shown;
  });

  app.post('/api/v1/notifications/:id/dismiss', write, async (request) => {
    const { id } = parseInput(z.object({ id: z.string().max(100) }), request.params);
    await actions.notifications.dismiss((await existing(id)).id);
    return {};
  });

  app.post('/api/v1/notifications/clear', write, async () => {
    await actions.notifications.dismissAll();
    return {};
  });

  app.get('/api/v1/follow_requests', requires('read:follows'), async () =>
    source.followRequests(),
  );

  for (const [name, action] of [
    ['authorize', 'approveFollower'],
    ['reject', 'removeFollower'],
  ] as const) {
    app.post(
      `/api/v1/follow_requests/:id/${name}`,
      requires('write:follows'),
      async (request) => {
        const { id } = parseInput(uuidSchema, request.params);
        // Solo solicitudes pendientes: rechazar no sirve para expulsar.
        if (!(await source.relationship(id))?.requested_by) {
          throw new NotFoundError('No hay ninguna solicitud.');
        }
        await actions[action](id);
        return source.relationship(id);
      },
    );
  }

  async function markers(wanted: string[]) {
    const saved = await actions.markers.list();
    return Object.fromEntries(
      saved
        .filter((marker) => wanted.includes(marker.timeline))
        .map(({ timeline, lastReadId, version, updatedAt }) => [
          timeline,
          {
            last_read_id: lastReadId,
            version,
            updated_at: updatedAt.toISOString(),
          },
        ]),
    );
  }

  app.get('/api/v1/markers', requires('read:statuses'), async (request) => {
    const query = request.query as Record<string, unknown>;
    return markers(list(query['timeline[]'] ?? query.timeline));
  });

  app.post('/api/v1/markers', requires('write:statuses'), async (request) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const saved: string[] = [];
    for (const timeline of MARKED_TIMELINES) {
      // En JSON viene anidado; en un formulario, como `home[last_read_id]`.
      const nested = body[timeline] as { last_read_id?: unknown } | undefined;
      const value = nested?.last_read_id ?? body[`${timeline}[last_read_id]`];
      if (value === undefined) continue;
      const id = parseInput(
        z
          .string()
          .max(100)
          .regex(/^[0-9a-f]+$/),
        value,
      );
      if (timeline === 'notifications') {
        // Lo leído en la aplicación queda leído también en la web.
        await actions.notifications.markReadUntil(cursorOf(id).createdAt);
      }
      await actions.markers.save(timeline, id);
      saved.push(timeline);
    }
    return markers(saved);
  });
}
