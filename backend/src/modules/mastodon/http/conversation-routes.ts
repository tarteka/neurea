/** Los mensajes directos, agrupados por con quién son. */
import type { FastifyInstance } from 'fastify';
import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { BearerAuth } from './auth.ts';
import type { ClientSource } from './client-routes.ts';
import type { Status } from './entities.ts';
import { MAX_LIMIT, page, pageSchema } from './paging.ts';

/** Páginas de mensajes que se miran para juntar conversaciones. */
const MAX_PAGES = 5;

export function conversationRoutes(
  app: FastifyInstance,
  deps: { auth: BearerAuth; source: ClientSource },
) {
  const { auth, source } = deps;
  const requires = (scope: string) => ({ onRequest: auth.requires(scope) });

  /** Una por cada grupo de personas, con su último mensaje. */
  async function conversations(ownerId: string) {
    const timeline = await source.messages();
    const found = new Map<string, { others: string[]; last: Status }>();
    let cursor: string | undefined;
    for (let i = 0; i < MAX_PAGES; i += 1) {
      const query = pageSchema.parse({ limit: MAX_LIMIT, max_id: cursor });
      const entries = await page(timeline, query);
      for (const status of await source.statuses(entries)) {
        const people = [status.account.id, ...status.mentions.map((m) => m.id)];
        const others = [...new Set(people)].filter((id) => id !== ownerId).sort();
        const key = others.join(' ');
        // Vienen de más reciente a más antiguo.
        if (!found.has(key)) found.set(key, { others, last: status });
        cursor = status.id;
      }
      if (entries.length < MAX_LIMIT) break;
    }
    return [...found.values()].slice(0, MAX_LIMIT);
  }

  async function view({ others, last }: { others: string[]; last: Status }) {
    const accounts = await Promise.all(others.map((id) => source.account(id)));
    return {
      id: last.id,
      unread: false,
      accounts: accounts.filter((account) => account !== null),
      last_status: last,
    };
  }

  async function all() {
    const owner = (await source.owner()) as { id: string } | null;
    return owner ? conversations(owner.id) : [];
  }

  app.get('/api/v1/conversations', requires('read:statuses'), async (request) => {
    // Van todas de una vez: no hay segunda página.
    const { max_id } = pageSchema.parse(request.query);
    return max_id ? [] : Promise.all((await all()).map(view));
  });

  app.post(
    '/api/v1/conversations/:id/read',
    requires('write:conversations'),
    async (request) => {
      const { id } = request.params as { id: string };
      const wanted = (await all()).find((item) => item.last.id === id);
      if (!wanted) throw new NotFoundError('No existe la conversación.');
      return view(wanted);
    },
  );
}
