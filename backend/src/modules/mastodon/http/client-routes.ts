/** La API de Mastodon, siempre con token y sin cookies. Aquí, lo que se lee. */
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { OAuthUseCases } from '../application/oauth.ts';
import type { AppPush } from '../application/app-push.ts';
import { conversationRoutes } from './conversation-routes.ts';
import { pushRoutes } from './push-routes.ts';
import { bearerAuth } from './auth.ts';
import { type ClientActions, targetFinder, writeRoutes } from './write-routes.ts';
import { type LibraryActions, libraryRoutes } from './library-routes.ts';
import { type NotificationActions, notificationRoutes } from './notification-routes.ts';
import {
  type Entry,
  link,
  MAX_LIMIT,
  page,
  pageSchema,
  type Timeline,
} from './paging.ts';
export type { Entry, Timeline };
import type { Emoji, Status } from './entities.ts';

export interface ClientSource {
  instance(): Promise<{
    title: string;
    description: string;
    contactEmail: string;
    rules: string[];
    thumbnail: string;
    maxCharacters: number;
  }>;
  owner(): Promise<object | null>;
  /** Lo que acompaña a la cuenta propia cuando es quien pregunta. */
  ownerSource(): Promise<object>;
  account(id: string): Promise<object | null>;
  accountByHandle(acct: string): Promise<object | null>;
  relationship(id: string): Promise<{ requested_by: boolean } | null>;
  emojis(): Promise<Emoji[]>;
  lists(): Promise<{ id: string; title: string }[]>;
  home(): Promise<Timeline>;
  local(): Promise<Timeline>;
  federated(): Promise<Timeline>;
  tag(tag: string): Promise<Timeline>;
  list(id: string): Promise<Timeline>;
  accountTimeline(id: string): Promise<Timeline | null>;
  /** Las fijadas; de las cuentas ajenas no se sabe. */
  pinned(accountId: string): Promise<Status[]>;
  /** Mensajes directos, enviados y recibidos. */
  messages(): Promise<Timeline>;
  /** En el mismo orden que las entradas. */
  statuses(entries: Entry[]): Promise<Status[]>;
  status(id: string): Promise<Status | null>;
  context(id: string): Promise<{ ancestors: Status[]; descendants: Status[] }>;
  notifications(filter: {
    types: string[];
    excluded: string[];
    accountId?: string | undefined;
  }): Timeline;
  notificationViews(entries: Entry[]): Promise<object[]>;
  followRequests(): Promise<object[]>;
  /** Ids de las cuentas de cada lista; null si no existe la cuenta. */
  connections(id: string, kind: 'followers' | 'following'): Promise<string[] | null>;
  searchAccounts(text: string, limit: number, following: boolean): Promise<object[]>;
}

const connectionsSchema = z.object({
  max_id: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(80).default(40),
});
const idSchema = z.object({ id: z.string().min(1).max(100) });
const idsSchema = z.object({ ids: z.array(z.string().max(100)).max(MAX_LIMIT) });
const uuid = (value: string) => {
  if (!z.uuid().safeParse(value).success) throw new NotFoundError('No existe.');
  return value;
};

export function mastodonClientRoutes(deps: {
  oauth: OAuthUseCases;
  source: ClientSource;
  actions: ClientActions & NotificationActions & LibraryActions;
  origin: string;
  push: AppPush;
  /** Versión de Neurea. */
  version: string;
}): FastifyPluginAsync {
  const { oauth, source, origin } = deps;
  // Las aplicaciones deciden qué ofrecer según la versión de Mastodon.
  const version = `4.0.0 (compatible; Neurea ${deps.version})`;

  const auth = bearerAuth(oauth);
  const { requires } = auth;

  const found = <T>(value: T | null): T => {
    if (value === null) throw new NotFoundError('No existe.');
    return value;
  };

  return async (app) => {
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof NotFoundError) {
        return reply.code(404).send({ error: 'Record not found' });
      }
      if (error instanceof InvalidInputError) {
        return reply.code(422).send({ error: error.message });
      }
      throw error;
    });

    async function timeline(
      request: FastifyRequest,
      reply: FastifyReply,
      entries: Timeline,
      keep: (status: Status) => boolean = () => true,
    ) {
      const query = parseInput(pageSchema, request.query);
      const items = await page(entries, query);
      link(origin, request, reply, items);
      return (await source.statuses(items)).filter(keep);
    }

    const { actions } = deps;
    const target = targetFinder(actions);
    const shared = { auth, source, origin };
    await writeRoutes(app, { ...shared, actions, target });
    notificationRoutes(app, { ...shared, actions });
    libraryRoutes(app, { ...shared, actions, target });
    pushRoutes(app, { auth, push: deps.push });
    conversationRoutes(app, { auth, source });

    // No hay anuncios ni tendencias, pero las aplicaciones los piden.
    for (const path of ['/api/v1/announcements', '/api/v1/trends/tags']) {
      app.get(path, { onRequest: requires('profile') }, async () => []);
    }

    // Lo público de la instancia.
    app.get('/api/v1/instance', async () => {
      const info = await source.instance();
      return {
        uri: new URL(origin).host,
        title: info.title,
        short_description: info.description,
        description: info.description,
        email: info.contactEmail,
        version,
        urls: {},
        stats: { user_count: 1, status_count: 0, domain_count: 0 },
        thumbnail: info.thumbnail,
        languages: ['es'],
        registrations: false,
        approval_required: false,
        invites_enabled: false,
        configuration: configuration(info.maxCharacters),
        contact_account: await source.owner(),
        rules: info.rules.map((text, i) => ({ id: String(i + 1), text })),
      };
    });

    app.get('/api/v2/instance', async () => {
      const info = await source.instance();
      return {
        domain: new URL(origin).host,
        title: info.title,
        version,
        source_url: 'https://www.gnu.org/licenses/agpl-3.0.html',
        description: info.description,
        usage: { users: { active_month: 1 } },
        thumbnail: { url: info.thumbnail },
        languages: ['es'],
        configuration: {
          ...configuration(info.maxCharacters),
          vapid: { public_key: await deps.push.publicKey() },
        },
        registrations: { enabled: false, approval_required: false, message: null },
        api_versions: { mastodon: 1 },
        contact: { email: info.contactEmail, account: await source.owner() },
        rules: info.rules.map((text, i) => ({ id: String(i + 1), text })),
      };
    });

    app.get('/api/v1/custom_emojis', async () => source.emojis());

    app.get(
      '/api/v1/accounts/verify_credentials',
      { onRequest: requires('profile') },
      async () => ({
        ...found(await source.owner()),
        source: await source.ownerSource(),
      }),
    );

    app.get(
      '/api/v1/preferences',
      { onRequest: requires('read:accounts') },
      async () => ({
        'posting:default:visibility': 'public',
        'posting:default:sensitive': false,
        'posting:default:language': null,
        'reading:expand:media': 'default',
        'reading:expand:spoilers': false,
      }),
    );

    app.get(
      '/api/v1/accounts/relationships',
      { onRequest: requires('read:follows') },
      async (request) => {
        const query = request.query as Record<string, unknown>;
        const { ids } = parseInput(idsSchema, {
          ids: [query['id[]'] ?? query.id ?? []].flat(),
        });
        const all = await Promise.all(ids.map((id) => source.relationship(uuid(id))));
        return all.filter((item) => item !== null);
      },
    );

    const accounts = { onRequest: requires('read:accounts') };
    app.get('/api/v1/accounts/lookup', accounts, async (request) => {
      const { acct } = parseInput(z.object({ acct: z.string().max(300) }), request.query);
      return found(await source.accountByHandle(acct));
    });

    app.get('/api/v1/accounts/:id', accounts, async (request) => {
      const { id } = parseInput(idSchema, request.params);
      return found(await source.account(uuid(id)));
    });

    for (const kind of ['followers', 'following'] as const) {
      app.get(`/api/v1/accounts/:id/${kind}`, accounts, async (request, reply) => {
        const { id } = parseInput(idSchema, request.params);
        const { max_id, limit } = parseInput(connectionsSchema, request.query);
        const ids = found(await source.connections(uuid(id), kind));
        const start = max_id ? ids.indexOf(max_id) + 1 : 0;
        // Si la cuenta de la que se partía ya no está, no se vuelve a empezar.
        if (max_id && !start) return [];
        const wanted = ids.slice(start, start + limit);
        const last = wanted.at(-1);
        if (last && start + limit < ids.length) {
          const next = new URL(request.url, origin);
          next.searchParams.set('max_id', last);
          reply.header('link', `<${next.href}>; rel="next"`);
        }
        const shown = await Promise.all(wanted.map((item) => source.account(item)));
        return shown.filter((account) => account !== null);
      });
    }

    const statuses = { onRequest: requires('read:statuses') };
    app.get('/api/v1/accounts/:id/statuses', statuses, async (request, reply) => {
      const { id } = parseInput(idSchema, request.params);
      const entries = found(await source.accountTimeline(uuid(id)));
      const query = parseInput(pageSchema, request.query);
      if (query.pinned) return source.pinned(uuid(id));
      return timeline(
        request,
        reply,
        entries,
        (item) =>
          !(query.only_media && !item.media_attachments.length) &&
          !(query.exclude_replies && item.in_reply_to_id) &&
          !(query.exclude_reblogs && item.reblog),
      );
    });

    app.get('/api/v1/timelines/home', statuses, async (request, reply) =>
      timeline(request, reply, await source.home()),
    );
    app.get('/api/v1/timelines/public', statuses, async (request, reply) => {
      const query = parseInput(pageSchema, request.query);
      return timeline(
        request,
        reply,
        await (query.local ? source.local() : source.federated()),
        (item) => !query.only_media || item.media_attachments.length > 0,
      );
    });
    app.get('/api/v1/timelines/tag/:tag', statuses, async (request, reply) => {
      const { tag } = parseInput(z.object({ tag: z.string().max(100) }), request.params);
      return timeline(request, reply, await source.tag(tag.toLowerCase()));
    });
    app.get(
      '/api/v1/timelines/list/:id',
      { onRequest: requires('read:lists') },
      async (request, reply) => {
        const { id } = parseInput(idSchema, request.params);
        return timeline(request, reply, await source.list(uuid(id)));
      },
    );

    app.get('/api/v1/statuses/:id', statuses, async (request) => {
      const { id } = parseInput(idSchema, request.params);
      return found(await source.status(id));
    });
    app.get('/api/v1/statuses/:id/context', statuses, async (request) => {
      const { id } = parseInput(idSchema, request.params);
      return source.context(id);
    });
  };
}

const configuration = (maxCharacters: number) => ({
  statuses: {
    max_characters: maxCharacters,
    max_media_attachments: 4,
    characters_reserved_per_url: 23,
  },
  media_attachments: {
    supported_mime_types: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'video/mp4',
      'video/webm',
      'audio/mpeg',
      'audio/ogg',
      'audio/mp4',
    ],
    description_limit: 1500,
    image_size_limit: 5 * 1024 * 1024,
    image_matrix_limit: 33_177_600,
    video_size_limit: 40 * 1024 * 1024,
    video_frame_rate_limit: 120,
    video_matrix_limit: 8_294_400,
  },
  polls: {
    max_options: 4,
    max_characters_per_option: 50,
    min_expiration: 300,
    max_expiration: 30 * 86_400,
  },
});
