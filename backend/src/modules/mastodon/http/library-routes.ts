/** Búsqueda, marcadores, encuestas, filtros y listas. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { filterUseCases } from '../../moderation/application/filters.ts';
import {
  type Filter,
  type FilterAction,
  normalizePhrase,
} from '../../moderation/domain/filter.ts';
import type { bookmarkUseCases } from '../../posts/application/bookmarks.ts';
import type { listUseCases } from '../../relationships/application/lists.ts';
import { extractTags } from '../../posts/domain/tags.ts';
import type { BearerAuth } from './auth.ts';
import type { ClientSource } from './client-routes.ts';
import { link, MAX_LIMIT, page, pageSchema, type Timeline } from './paging.ts';
import type { Target } from './write-routes.ts';

export interface LibraryActions {
  bookmark: ReturnType<typeof bookmarkUseCases>['set'];
  bookmarked(): Promise<Timeline>;
  favourites(): Promise<Timeline>;
  pin(accountId: string, postId: string, pinned: boolean): Promise<void>;
  searchPosts(text: string): Promise<Timeline>;
  /** Busca en su servidor la cuenta de una dirección. Null si no la hay. */
  resolveAccount(query: string): Promise<string | null>;
  vote(postId: string, choices: number[]): Promise<void>;
  filters: ReturnType<typeof filterUseCases>;
  lists: ReturnType<typeof listUseCases>;
}

const uuidSchema = z.object({ id: z.uuid() });
const idSchema = z.object({ id: z.string().min(1).max(100) });
const searchSchema = z.object({
  q: z
    .string()
    .trim()
    .max(300)
    .refine((value) => !value.includes('\0')),
  type: z.enum(['accounts', 'hashtags', 'statuses']).optional(),
  resolve: z.enum(['true', 'false']).optional(),
  following: z.enum(['true', 'false']).optional(),
  max_id: z.string().max(100).optional(),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).default(20),
});
const title = z.string().max(500);
const CONTEXTS = ['home', 'notifications', 'public', 'thread', 'account'];

const toAction = (value: unknown, fallback: FilterAction): FilterAction =>
  value === 'hide' ? 'hide' : value === 'warn' || value === 'blur' ? 'warn' : fallback;

/** Cada filtro nuestro es una palabra o frase, en todas partes y sin caducidad. */
const keyword = (filter: Filter) => ({
  id: filter.id,
  keyword: filter.phrase,
  whole_word: true,
});
const filterView = (filter: Filter) => ({
  id: filter.id,
  title: filter.phrase,
  context: CONTEXTS,
  filter_action: filter.action,
  expires_at: null,
  keywords: [keyword(filter)],
  statuses: [],
});

/** Las palabras de un filtro, vengan en JSON o como formulario. */
function keywordsOf(body: Record<string, unknown>) {
  const nested = body.keywords_attributes;
  if (nested && typeof nested === 'object') {
    return Object.values(nested as Record<string, Record<string, unknown>>);
  }
  const flat = body['keywords_attributes[][keyword]'] ?? body['keywords_attributes[]'];
  return [flat ?? []].flat().map((value) => ({ keyword: value }));
}

const bodyOf = (request: FastifyRequest) =>
  (request.body ?? {}) as Record<string, unknown>;

export function libraryRoutes(
  app: FastifyInstance,
  deps: {
    auth: BearerAuth;
    actions: LibraryActions;
    source: ClientSource;
    origin: string;
    target: Target;
  },
) {
  const { auth, actions, source, origin, target } = deps;
  const requires = (scope: string) => ({ onRequest: auth.requires(scope) });

  // Búsqueda.
  async function accounts(
    q: string,
    options: { resolve: boolean; following: boolean; limit: number },
  ) {
    const found = await source.searchAccounts(q, options.limit, options.following);
    if (!options.resolve || options.following) return found;
    const id = await actions.resolveAccount(q);
    const resolved = id && (await source.account(id));
    if (!resolved) return found;
    const others = found.filter((item) => (item as { id: string }).id !== id);
    return [resolved, ...others].slice(0, options.limit);
  }

  app.get('/api/v2/search', requires('read:search'), async (request) => {
    const input = parseInput(searchSchema, request.query);
    const limit = Math.min(input.limit, MAX_LIMIT);
    const wanted = (type: string) => !input.type || input.type === type;
    const empty = { accounts: [], statuses: [], hashtags: [] };
    if (!input.q) return empty;

    // Solo las publicaciones se paginan: lo demás sale entero la primera vez.
    const first = input.offset === 0;
    const statuses = async () => {
      // Leer publicaciones, también las privadas, pide su propio permiso.
      if (!first || !auth.can(request, 'read:statuses')) return [];
      const query = parseInput(pageSchema, { max_id: input.max_id, limit });
      return source.statuses(await page(await actions.searchPosts(input.q), query));
    };
    const [tag] = extractTags(`#${input.q.replace(/^#/, '')}`);
    return {
      accounts:
        wanted('accounts') && first
          ? await accounts(input.q, {
              resolve: input.resolve === 'true',
              following: input.following === 'true',
              limit,
            })
          : [],
      statuses: wanted('statuses') ? await statuses() : [],
      hashtags:
        wanted('hashtags') &&
        first &&
        tag &&
        tag === input.q.replace(/^#/, '').toLowerCase()
          ? [
              {
                name: tag,
                url: `${origin}/etiquetas/${encodeURIComponent(tag)}`,
                history: [],
              },
            ]
          : [],
    };
  });

  app.get('/api/v1/accounts/search', requires('read:accounts'), async (request) => {
    const input = parseInput(searchSchema, request.query);
    if (!input.q || input.offset > 0) return [];
    return accounts(input.q, {
      resolve: input.resolve === 'true',
      following: input.following === 'true',
      limit: Math.min(input.limit, MAX_LIMIT),
    });
  });

  app.get('/api/v1/favourites', requires('read:favourites'), async (request, reply) => {
    const query = parseInput(pageSchema, request.query);
    const items = await page(await actions.favourites(), query);
    link(origin, request, reply, items);
    return source.statuses(items);
  });

  // Marcadores.
  app.get('/api/v1/bookmarks', requires('read:bookmarks'), async (request, reply) => {
    const query = parseInput(pageSchema, request.query);
    const items = await page(await actions.bookmarked(), query);
    link(origin, request, reply, items);
    return source.statuses(items);
  });

  for (const [name, active] of [
    ['bookmark', true],
    ['unbookmark', false],
  ] as const) {
    app.post(
      `/api/v1/statuses/:id/${name}`,
      requires('write:bookmarks'),
      async (request) => {
        const found = await target(parseInput(idSchema, request.params).id);
        const kind = found.own ? 'local' : 'remote';
        await actions.bookmark({ kind, id: found.post.id }, active);
        return source.status(parseInput(idSchema, request.params).id);
      },
    );
  }

  // Fijadas en el perfil: solo lo propio.
  for (const [name, pinned] of [
    ['pin', true],
    ['unpin', false],
  ] as const) {
    app.post(
      `/api/v1/statuses/:id/${name}`,
      requires('write:accounts'),
      async (request) => {
        const { id } = parseInput(idSchema, request.params);
        const found = await target(id);
        if (!found.own)
          throw new InvalidInputError('Solo se fija lo propio.', 'pin_remote');
        await actions.pin(auth.accountId(request), found.post.id, pinned);
        return source.status(id);
      },
    );
  }

  // Encuestas: su identificador es el de la publicación.
  async function poll(id: string) {
    const status = await source.status(id);
    if (!status?.poll) throw new NotFoundError('No existe la encuesta.');
    return status.poll;
  }

  app.get('/api/v1/polls/:id', requires('read:statuses'), async (request) =>
    poll(parseInput(idSchema, request.params).id),
  );

  app.post('/api/v1/polls/:id/votes', requires('write:statuses'), async (request) => {
    const { id } = parseInput(idSchema, request.params);
    const body = bodyOf(request);
    const choices = parseInput(
      z.array(z.coerce.number().int().min(0).max(100)).min(1).max(10),
      [body.choices ?? []].flat(),
    );
    const found = await target(id);
    if (found.own) {
      throw new InvalidInputError('No puedes votar tu encuesta.', 'own_poll');
    }
    await actions.vote(found.post.id, choices);
    return poll(id);
  });

  // Filtros.
  const filters = () => actions.filters.list();
  async function filter(id: string) {
    const found = (await filters()).find((item) => item.id === id);
    if (!found) throw new NotFoundError('No existe el filtro.');
    return found;
  }
  async function created(phrase: unknown, action: FilterAction) {
    const text = parseInput(title, phrase);
    const saved = await actions.filters.save(text, action);
    return saved.find((item) => item.phrase === normalizePhrase(text))!;
  }
  /** Una caducidad que no se cumple dejaría escondido algo para siempre. */
  function permanent(body: Record<string, unknown>) {
    if (body.expires_in) {
      throw new InvalidInputError('Los filtros no caducan.', 'filter_expiry');
    }
  }
  const readFilters = requires('read:filters');
  const writeFilters = requires('write:filters');

  app.get('/api/v2/filters', readFilters, async () => (await filters()).map(filterView));
  app.get('/api/v1/filters', readFilters, async () =>
    (await filters()).map((item) => ({
      id: item.id,
      phrase: item.phrase,
      context: CONTEXTS,
      whole_word: true,
      expires_at: null,
      irreversible: false,
    })),
  );
  app.get('/api/v2/filters/:id', readFilters, async (request) =>
    filterView(await filter(parseInput(uuidSchema, request.params).id)),
  );
  app.get('/api/v2/filters/:id/keywords', readFilters, async (request) => [
    keyword(await filter(parseInput(uuidSchema, request.params).id)),
  ]);

  app.post('/api/v2/filters', writeFilters, async (request) => {
    const body = bodyOf(request);
    permanent(body);
    const action = toAction(body.filter_action, 'warn');
    const words = keywordsOf(body).map((item) => item.keyword);
    // Sin palabras, se filtra el título; con varias, un filtro por cada una.
    const results = [];
    for (const word of words.length ? words.slice(0, 20) : [body.title]) {
      results.push(await created(word, action));
    }
    return filterView(results[0]!);
  });

  app.put('/api/v2/filters/:id', writeFilters, async (request) => {
    const current = await filter(parseInput(uuidSchema, request.params).id);
    const body = bodyOf(request);
    permanent(body);
    const action = toAction(body.filter_action, current.action);
    // El título no se guarda aparte: manda la palabra.
    let phrase = current.phrase;
    for (const item of keywordsOf(body) as Record<string, unknown>[]) {
      const text = item.keyword;
      if (item._destroy) continue;
      if (item.id === current.id && text !== undefined) {
        phrase = parseInput(title, text);
      } else if (item.id === undefined && text !== undefined) {
        await created(text, action);
      }
    }
    await actions.filters.update(current.id, phrase, action);
    return filterView(await filter(current.id));
  });

  app.delete('/api/v2/filters/:id', writeFilters, async (request) => {
    const { id } = parseInput(uuidSchema, request.params);
    await filter(id);
    await actions.filters.remove(id);
    return {};
  });

  app.post('/api/v2/filters/:id/keywords', writeFilters, async (request) => {
    const current = await filter(parseInput(uuidSchema, request.params).id);
    return keyword(await created(bodyOf(request).keyword, current.action));
  });
  app.get('/api/v2/filters/keywords/:id', readFilters, async (request) =>
    keyword(await filter(parseInput(uuidSchema, request.params).id)),
  );
  app.put('/api/v2/filters/keywords/:id', writeFilters, async (request) => {
    const current = await filter(parseInput(uuidSchema, request.params).id);
    const phrase = parseInput(title, bodyOf(request).keyword ?? current.phrase);
    await actions.filters.update(current.id, phrase, current.action);
    return keyword(await filter(current.id));
  });
  app.delete('/api/v2/filters/keywords/:id', writeFilters, async (request) => {
    const { id } = parseInput(uuidSchema, request.params);
    await filter(id);
    await actions.filters.remove(id);
    return {};
  });

  // Listas.
  const view = (list: { id: string; title: string }) => ({
    id: list.id,
    title: list.title,
    replies_policy: 'list',
    exclusive: false,
  });
  const readLists = requires('read:lists');
  const writeLists = requires('write:lists');
  const listId = (request: FastifyRequest) => parseInput(uuidSchema, request.params).id;

  app.get('/api/v1/lists', readLists, async () => (await actions.lists.all()).map(view));
  app.get('/api/v1/lists/:id', readLists, async (request) =>
    view(await actions.lists.get(listId(request))),
  );
  app.post('/api/v1/lists', writeLists, async (request) =>
    view(await actions.lists.create(parseInput(title, bodyOf(request).title))),
  );
  app.put('/api/v1/lists/:id', writeLists, async (request) => {
    const id = listId(request);
    const { title: next } = bodyOf(request);
    if (next !== undefined) await actions.lists.rename(id, parseInput(title, next));
    return view(await actions.lists.get(id));
  });
  app.delete('/api/v1/lists/:id', writeLists, async (request) => {
    const id = listId(request);
    await actions.lists.get(id);
    await actions.lists.remove(id);
    return {};
  });

  app.get('/api/v1/lists/:id/accounts', readLists, async (request) => {
    const { memberIds } = await actions.lists.get(listId(request));
    const found = await Promise.all(memberIds.map((id) => source.account(id)));
    return found.filter((item) => item !== null);
  });

  /** Las cuentas van en el cuerpo o en la consulta, según la aplicación. */
  function members(request: FastifyRequest) {
    const body = bodyOf(request);
    const query = request.query as Record<string, unknown>;
    return parseInput(
      z.array(z.uuid()).min(1).max(MAX_LIMIT),
      [body.account_ids ?? query['account_ids[]'] ?? query.account_ids ?? []].flat(),
    );
  }
  app.post('/api/v1/lists/:id/accounts', writeLists, async (request) => {
    const id = listId(request);
    for (const account of members(request)) await actions.lists.addMember(id, account);
    return {};
  });
  app.delete('/api/v1/lists/:id/accounts', writeLists, async (request) => {
    const id = listId(request);
    for (const account of members(request)) {
      await actions.lists.removeMember(id, account);
    }
    return {};
  });

  app.get('/api/v1/accounts/:id/lists', readLists, async (request) => {
    const { id } = parseInput(uuidSchema, request.params);
    const all = await Promise.all(
      (await actions.lists.all()).map((list) => actions.lists.get(list.id)),
    );
    return all.filter((list) => list.memberIds.includes(id)).map(view);
  });
}
