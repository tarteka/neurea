/** Publicar, subir archivos, reaccionar y seguir desde una aplicación. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { PostUseCases } from '../../posts/application/posts.ts';
import {
  DESCRIPTION_MAX_LENGTH,
  MAX_AV_BYTES,
  type MediaRepository,
} from '../../posts/domain/media.ts';
import type { Post } from '../../posts/domain/post.ts';
import type { ReactionKind } from '../../posts/domain/reaction.ts';
import type { RemotePost, RemotePostRepository } from '../../posts/domain/remote-post.ts';
import type { Visibility } from '../../posts/domain/visibility.ts';
import type { BearerAuth } from './auth.ts';
import { acceptForms } from './body.ts';
import type { ClientSource } from './client-routes.ts';
import { attachment, parseStatusId, reblog, statusId } from './entities.ts';

export interface ClientActions {
  posts: Pick<PostUseCases, 'create' | 'delete' | 'findById'>;
  remotePosts: Pick<RemotePostRepository, 'findById'>;
  media: Pick<MediaRepository, 'find' | 'describe'>;
  upload(accountId: string, data: Uint8Array): Promise<{ id: string }>;
  /** Lo que la web hace antes de devolver lo recién publicado. */
  prepare(post: Post): Promise<void>;
  react(remotePostId: string, kind: ReactionKind, active: boolean): Promise<void>;
  follow(accountId: string): Promise<void>;
  unfollow(accountId: string): Promise<void>;
}

const MAX_STATUS_BYTES = 256 * 1024;
/** El archivo más las marcas del formulario. */
const MAX_UPLOAD_BYTES = MAX_AV_BYTES + 64 * 1024;
const IDEMPOTENCY_TTL_MS = 60 * 60_000;
const MAX_REMEMBERED = 100;

const VISIBILITY: Record<string, Visibility> = {
  public: 'public',
  unlisted: 'unlisted',
  private: 'followers',
  direct: 'direct',
};

const flag = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');
const optionalText = (max: number) => z.string().max(max).nullish();
const statusSchema = z.object({
  status: optionalText(40_000),
  media_ids: z.array(z.uuid()).max(10).nullish(),
  in_reply_to_id: optionalText(100),
  sensitive: flag.nullish(),
  spoiler_text: optionalText(1000),
  visibility: z.enum(['public', 'unlisted', 'private', 'direct']).nullish(),
  scheduled_at: optionalText(100),
  poll: z
    .object({
      options: z.array(z.string().max(200)).max(10),
      expires_in: z.coerce.number().int(),
      multiple: flag.nullish(),
    })
    .nullish(),
});
const description = z
  .string()
  .max(5000)
  .transform((value) => value.trim())
  .refine(
    (value) => [...value].length <= DESCRIPTION_MAX_LENGTH && !value.includes('\0'),
  );
const idSchema = z.object({ id: z.string().min(1).max(100) });

/** En un formulario la encuesta llega como `poll[options][]`, `poll[expires_in]`… */
function withPoll(body: unknown) {
  const fields = (body ?? {}) as Record<string, unknown>;
  const options = fields['poll[options]'];
  if (!options) return fields;
  return {
    ...fields,
    poll: {
      options: [options].flat(),
      expires_in: fields['poll[expires_in]'],
      multiple: fields['poll[multiple]'],
    },
  };
}

/** La publicación a la que apunta un identificador, propia o ajena. */
export type Target = (
  value: string,
) => Promise<{ own: true; post: Post } | { own: false; post: RemotePost }>;

export async function writeRoutes(
  app: FastifyInstance,
  deps: {
    target: Target;
    auth: BearerAuth;
    actions: ClientActions;
    source: ClientSource;
    origin: string;
    now?: () => number;
  },
) {
  const { auth, actions, source, origin, target, now = Date.now } = deps;
  const requires = (scope: string) => ({ onRequest: auth.requires(scope) });
  const shown = async (post: { createdAt: Date; id: string }) => {
    const status = await source.status(statusId(post));
    if (!status) throw new NotFoundError('No existe la publicación.');
    return status;
  };

  // Si se corta la red, la aplicación repite el envío con la misma clave.
  const sent = new Map<string, { until: number; post: Promise<Post> }>();
  function once(key: string | undefined, publish: () => Promise<Post>) {
    for (const [known, entry] of sent) {
      if (entry.until > now() && sent.size <= MAX_REMEMBERED) break;
      sent.delete(known);
    }
    if (!key) return publish();
    const known = sent.get(key);
    if (known) return known.post;
    const post = publish();
    sent.set(key, { until: now() + IDEMPOTENCY_TTL_MS, post });
    // Lo que falla se puede volver a intentar.
    post.catch(() => sent.delete(key));
    return post;
  }

  acceptForms(app, MAX_STATUS_BYTES);

  app.post(
    '/api/v1/statuses',
    { ...requires('write:statuses'), bodyLimit: MAX_STATUS_BYTES },
    async (request) => {
      const input = parseInput(statusSchema, withPoll(request.body));
      if (input.scheduled_at) {
        throw new InvalidInputError(
          'No se pueden programar publicaciones.',
          'no_schedule',
        );
      }
      const parent = input.in_reply_to_id ? await target(input.in_reply_to_id) : null;
      const key = request.headers['idempotency-key'];
      const post = await once(
        typeof key === 'string' && key.length <= 200 ? key : undefined,
        async () => {
          const media = await Promise.all(
            (input.media_ids ?? []).map(async (id) => ({
              id,
              description: (await actions.media.find(id))?.description ?? '',
            })),
          );
          const created = await actions.posts.create(auth.accountId(request), {
            content: input.status ?? '',
            media,
            contentWarning: input.spoiler_text || null,
            sensitive: input.sensitive ?? false,
            ...(input.visibility && { visibility: VISIBILITY[input.visibility]! }),
            ...(parent &&
              (parent.own
                ? { inReplyToId: parent.post.id }
                : { inReplyToRemoteId: parent.post.id })),
            ...(input.poll && {
              poll: {
                options: input.poll.options,
                expiresIn: input.poll.expires_in,
                multiple: input.poll.multiple ?? false,
              },
            }),
          });
          await actions.prepare(created);
          return created;
        },
      );
      return shown(post);
    },
  );

  app.delete('/api/v1/statuses/:id', requires('write:statuses'), async (request) => {
    const found = await target(parseInput(idSchema, request.params).id);
    if (!found.own) throw new NotFoundError('No existe la publicación.');
    const status = await shown(found.post);
    await actions.posts.delete(auth.accountId(request), found.post.id);
    // Con el texto, para «borrar y volver a escribir».
    return { ...status, text: found.post.content };
  });

  for (const [name, kind, active, scope] of [
    ['favourite', 'like', true, 'write:favourites'],
    ['unfavourite', 'like', false, 'write:favourites'],
    ['reblog', 'boost', true, 'write:statuses'],
    ['unreblog', 'boost', false, 'write:statuses'],
  ] as const) {
    app.post(`/api/v1/statuses/:id/${name}`, requires(scope), async (request) => {
      const found = await target(parseInput(idSchema, request.params).id);
      if (found.own) {
        throw new InvalidInputError(
          'Las publicaciones propias no se pueden marcar ni republicar.',
          'own_reaction',
        );
      }
      await actions.react(found.post.id, kind, active);
      const status = await shown(found.post);
      if (name !== 'reblog') return status;
      // Mastodon contesta con la republicación, que envuelve a la original.
      const me = await source.owner();
      return reblog(
        { createdAt: new Date(now()), id: found.post.id },
        me as typeof status.account,
        status,
      );
    });
  }

  for (const action of ['follow', 'unfollow'] as const) {
    app.post(
      `/api/v1/accounts/:id/${action}`,
      requires('write:follows'),
      async (request) => {
        const { id } = parseInput(z.object({ id: z.uuid() }), request.params);
        await actions[action](id);
        return source.relationship(id);
      },
    );
  }

  // Los archivos, en su propio ámbito: solo aquí se admiten cuerpos grandes.
  await app.register(async (upload) => {
    upload.removeContentTypeParser([
      'multipart/form-data',
      'application/x-www-form-urlencoded',
    ]);
    acceptForms(upload, MAX_UPLOAD_BYTES);

    const view = async (id: string, accountId: string) => {
      const found = await actions.media.find(id);
      if (!found || found.accountId !== accountId) {
        throw new NotFoundError('No existe el archivo.');
      }
      const { mediaType, width, height } = found;
      return attachment(
        origin,
        {
          id,
          mediaType,
          width,
          height,
          description: found.description,
          url: `/api/media/${id}`,
        },
        0,
      );
    };

    for (const path of ['/api/v1/media', '/api/v2/media']) {
      upload.post(
        path,
        { ...requires('write:media'), bodyLimit: MAX_UPLOAD_BYTES },
        async (request) => {
          const body = (request.body ?? {}) as Record<string, unknown>;
          if (!(body.file instanceof File)) {
            throw new InvalidInputError('Falta el archivo.', 'file_missing');
          }
          // Antes de guardar nada: una descripción mala no deja el archivo suelto.
          const text = parseInput(description, body.description ?? '');
          const accountId = auth.accountId(request);
          const data = new Uint8Array(await body.file.arrayBuffer());
          const { id } = await actions.upload(accountId, data);
          if (text) await actions.media.describe(id, accountId, text);
          return view(id, accountId);
        },
      );
    }

    upload.get('/api/v1/media/:id', requires('write:media'), async (request) => {
      const { id } = parseInput(z.object({ id: z.uuid() }), request.params);
      return view(id, auth.accountId(request));
    });

    upload.put('/api/v1/media/:id', requires('write:media'), async (request) => {
      const { id } = parseInput(z.object({ id: z.uuid() }), request.params);
      const body = (request.body ?? {}) as Record<string, unknown>;
      const accountId = auth.accountId(request);
      if (body.description !== undefined) {
        const text = parseInput(description, body.description);
        await actions.media.describe(id, accountId, text);
      }
      return view(id, accountId);
    });
  });
}

/** Falla con 404 si no existe o se borró. */
export function targetFinder(
  actions: Pick<ClientActions, 'posts' | 'remotePosts'>,
): Target {
  return async (value) => {
    const id = parseStatusId(value)?.id;
    const own = id ? await actions.posts.findById(id) : null;
    if (own && !own.deletedAt) return { own: true, post: own };
    const post = id ? await actions.remotePosts.findById(id) : null;
    if (!post || post.deletedAt) throw new NotFoundError('No existe la publicación.');
    return { own: false, post };
  };
}
