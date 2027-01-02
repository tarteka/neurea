import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { PostUseCases } from '../application/posts.ts';
import { postHtml } from '../../../shared/html/render.ts';
import type { CardView } from '../application/link-cards.ts';
import { firstLink } from '../domain/link-card.ts';
import { isClosed, type PollResults } from '../domain/poll.ts';
import { POST_FORMATS, type Post } from '../domain/post.ts';
import { VISIBILITIES } from '../domain/visibility.ts';

export interface PostAuthor {
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface PostCounts {
  favourites: number;
  boosts: number;
}

/** Lo que aporta una publicación de otro servidor a una conversación. */
export interface RemoteThread {
  parent: object | null;
  replies: { createdAt: Date; view: object }[];
}

export interface PostRoutesDependencies {
  posts: PostUseCases;
  /** Publicaciones propias con su autor y contadores. */
  present: (posts: Post[]) => Promise<object[]>;
  remoteThread: (post: Post) => Promise<RemoteThread>;
  requireSession: onRequestAsyncHookHandler;
  /** Se completa antes de devolver lo recién escrito. */
  prepare?: (post: Post) => Promise<void>;
}

const listSchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const mediaSchema = z
  .array(z.strictObject({ id: z.uuid(), description: z.string().max(5000) }))
  .max(10)
  .optional();
// Holgado: el límite de verdad lo pone la instancia.
const contentSchema = z.string().max(40_000);
const createSchema = z.strictObject({
  content: contentSchema,
  format: z.enum(POST_FORMATS).optional(),
  inReplyToId: z.uuid().nullish(),
  inReplyToRemoteId: z.uuid().nullish(),
  quoteId: z.uuid().nullish(),
  quoteRemoteId: z.uuid().nullish(),
  media: mediaSchema,
  poll: z
    .strictObject({
      options: z.array(z.string().max(200)).max(10),
      multiple: z.boolean().optional(),
      expiresIn: z.number().int(),
    })
    .nullish(),
  visibility: z.enum(VISIBILITIES).optional(),
  contentWarning: z.string().max(1000).nullish(),
  sensitive: z.boolean().optional(),
});
const editSchema = z.strictObject({
  content: contentSchema,
  format: z.enum(POST_FORMATS).optional(),
  media: mediaSchema,
  contentWarning: z.string().max(1000).nullish(),
  sensitive: z.boolean().optional(),
});
const paramsSchema = z.object({ id: z.uuid() });
const tagSchema = z.object({ tag: z.string().min(1).max(100) });

/** Como se ve en nuestra web. */
const webHtml = (post: Post, emojis?: Map<string, string>) =>
  postHtml(post.content, post.format, {
    mentions: post.mentions,
    tagBase: '/etiquetas/',
    fullMentions: true,
    ...(emojis && { emojis }),
  });

/** El enlace que lleva vista previa; con archivos adjuntos no la hay. */
export const cardLink = (post: Post) =>
  post.attachments.length ? null : firstLink(webHtml(post));

export const presentPost = (
  post: Post,
  author: PostAuthor | null,
  counts: PostCounts,
  card: CardView = null,
  emojis?: Map<string, string>,
  bookmarked = false,
  results?: PollResults,
) => ({
  id: post.id,
  content: post.content,
  format: post.format,
  contentHtml: webHtml(post, emojis),
  card,
  inReplyToId: post.inReplyToId,
  visibility: post.visibility,
  replyingTo: post.remoteParent && {
    handle: post.remoteParent.handle,
    url: post.remoteParent.url,
  },
  mentions: post.mentions.map(({ handle, url }) => ({ handle, url })),
  attachments: post.attachments.map((file) => ({
    ...file,
    mediaType: file.mediaType ?? 'image/webp',
    url: `/api/media/${file.id}`,
  })),
  contentWarning: post.contentWarning,
  sensitive: post.sensitive,
  createdAt: post.createdAt.toISOString(),
  editedAt: post.editedAt?.toISOString() ?? null,
  author,
  ...counts,
  bookmarked,
  poll: post.poll && {
    options: post.poll.options.map((name, i) => ({
      name,
      votes: results?.votes[i] ?? 0,
    })),
    multiple: post.poll.multiple,
    expiresAt: post.poll.expiresAt,
    closed: isClosed(post.poll),
    voters: results?.voters ?? 0,
    ownVotes: null,
  },
});

export function postRoutes(deps: PostRoutesDependencies): FastifyPluginAsync {
  const { posts, present, requireSession } = deps;
  const authenticated = { onRequest: requireSession };
  const one = async (post: Post) => (await present([post]))[0]!;

  async function page(query: unknown, tag?: string) {
    const { cursor, limit } = parseInput(listSchema, query);
    const found = await posts.list(limit, cursor, { tag });
    return { items: await present(found.items), nextCursor: found.nextCursor };
  }

  return async (app) => {
    app.get('/posts', authenticated, async (request) => page(request.query));

    app.get('/tags/:tag', authenticated, async (request) => {
      const { tag } = parseInput(tagSchema, request.params);
      return page(request.query, tag.normalize('NFC').toLowerCase());
    });

    app.post('/posts', authenticated, async (request, reply) => {
      const body = parseInput(createSchema, request.body);
      const post = await posts.create(request.accountId, body);
      await deps.prepare?.(post);
      reply.code(201);
      return one(post);
    });

    app.patch('/posts/:id', authenticated, async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      const { content, media, ...marks } = parseInput(editSchema, request.body);
      const post = await posts.edit(request.accountId, id, content, media, marks);
      await deps.prepare?.(post);
      return one(post);
    });

    app.get('/posts/:id', authenticated, async (request) => {
      const { id } = parseInput(paramsSchema, request.params);
      const { post, parent, replies } = await posts.thread(id);
      const remote = await deps.remoteThread(post);
      const local = await present(replies);
      return {
        post: await one(post),
        parent: parent
          ? parent.deletedAt
            ? { deleted: true }
            : await one(parent)
          : remote.parent,
        replies: [
          ...replies.map((reply, i) => ({ createdAt: reply.createdAt, view: local[i] })),
          ...remote.replies,
        ]
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((reply) => reply.view),
      };
    });

    app.delete('/posts/:id', authenticated, async (request, reply) => {
      const { id } = parseInput(paramsSchema, request.params);
      await posts.delete(request.accountId, id);
      return reply.code(204).send();
    });
  };
}
