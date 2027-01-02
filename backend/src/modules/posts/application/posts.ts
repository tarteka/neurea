import { decodeCursor, toPage } from '../../../shared/domain/cursor.ts';
import {
  GoneError,
  InvalidInputError,
  NotFoundError,
} from '../../../shared/domain/errors.ts';
import {
  type Attachment,
  DESCRIPTION_MAX_LENGTH,
  MAX_ATTACHMENTS,
  type MediaRepository,
} from '../domain/media.ts';
import { extractHandles, type Mention, type MentionResolver } from '../domain/mention.ts';
import {
  normalizeContent,
  normalizeWarning,
  type Post,
  type PostFilter,
  type PostFormat,
  type PostPublisher,
  type PostRepository,
  type RemoteParent,
} from '../domain/post.ts';
import { type NewPollInput, newPoll } from '../domain/poll.ts';
import type { PostQuote } from '../domain/quote.ts';
import { isOpen, type Visibility } from '../domain/visibility.ts';
import { extractTags } from '../domain/tags.ts';

export const REPLIES_LIMIT = 100;

export interface Marks {
  contentWarning?: string | null | undefined;
  sensitive?: boolean | undefined;
}

export interface NewPostInput extends Marks {
  content: string;
  format?: PostFormat | undefined;
  inReplyToId?: string | null | undefined;
  inReplyToRemoteId?: string | null | undefined;
  /** Publicación propia o ajena que se cita. */
  quoteId?: string | null | undefined;
  quoteRemoteId?: string | null | undefined;
  media?: MediaInput[] | undefined;
  poll?: NewPollInput | null | undefined;
  /** Sin indicarla, la de la publicación a la que se responde, o pública. */
  visibility?: Visibility | undefined;
}

export interface MediaInput {
  id: string;
  description: string;
}

export type QuoteTarget = { local: string } | { remote: string };

export function postUseCases(deps: {
  posts: PostRepository;
  media: MediaRepository;
  publisher?: PostPublisher;
  /** Sin indicarlo, el límite de fábrica. */
  maxLength?: () => Promise<number>;
  mentions?: MentionResolver;
  /** Falla si la publicación remota no existe o no se puede responder. */
  remoteParent?: (id: string) => Promise<RemoteParent & { visibility: Visibility }>;
  /** Falla si la publicación no existe o no se puede citar. */
  quoted?: (target: QuoteTarget) => Promise<PostQuote>;
}) {
  const { posts, media, publisher } = deps;

  /** A quien se responde se le menciona siempre, aunque no se escriba. */
  async function mentionsFor(
    content: string,
    parent: RemoteParent | null,
    visibility: Visibility,
    /** Destinatarios que se conservan aunque no se escriban. */
    kept: Mention[] = [],
  ) {
    const mentions: Mention[] = (await deps.mentions?.resolve(content)) ?? [];
    // Lo privado no puede perder destinatarios sin avisar.
    if (!isOpen(visibility) && mentions.length < extractHandles(content).length) {
      throw new InvalidInputError(
        'No se ha podido encontrar a alguien mencionado.',
        'mention_not_found',
      );
    }
    for (const mention of kept) {
      if (!mentions.some((m) => m.actorUri === mention.actorUri)) mentions.push(mention);
    }
    if (parent && !mentions.some((m) => m.actorUri === parent.actorUri)) {
      const { handle, actorUri, authorUrl } = parent;
      mentions.push({ handle, actorUri, url: authorUrl });
    }
    if (visibility === 'direct' && mentions.length === 0) {
      throw new InvalidInputError(
        'Un mensaje directo debe mencionar a alguien.',
        'direct_without_mention',
      );
    }
    return mentions;
  }

  /** `postId`: la publicación que se edita, cuyos archivos ya son suyos. */
  async function attachments(
    authorId: string,
    requested: MediaInput[],
    postId: string | null = null,
  ): Promise<Attachment[]> {
    if (requested.length > MAX_ATTACHMENTS) {
      throw new InvalidInputError(
        `Máximo ${MAX_ATTACHMENTS} archivos.`,
        'too_many_attachments',
        { max: MAX_ATTACHMENTS },
      );
    }
    if (new Set(requested.map((item) => item.id)).size !== requested.length) {
      throw new InvalidInputError('Hay un archivo repetido.', 'duplicate_file');
    }
    return Promise.all(
      requested.map(async ({ id, description }) => {
        const found = await media.find(id);
        const usable = found && (found.postId === null || found.postId === postId);
        if (!found || found.accountId !== authorId || !usable) {
          throw new InvalidInputError('El archivo ya no está disponible.', 'file_gone');
        }
        const text = description.trim();
        if ([...text].length > DESCRIPTION_MAX_LENGTH) {
          throw new InvalidInputError(
            'La descripción del archivo es muy larga.',
            'file_description_too_long',
          );
        }
        const { width, height, mediaType } = found;
        return { id, description: text, width, height, mediaType };
      }),
    );
  }

  return {
    findById: (id: string) => posts.findById(id),
    /** Para mezclar con otras fuentes. */
    listAfter: posts.list.bind(posts),
    count: () => posts.count(),

    async create(authorId: string, input: NewPostInput) {
      const { inReplyToId = null, inReplyToRemoteId = null } = input;
      const files = await attachments(authorId, input.media ?? []);
      const content = normalizeContent(
        input.content,
        files.length > 0,
        await deps.maxLength?.(),
      );
      if (inReplyToId && inReplyToRemoteId) {
        throw new InvalidInputError(
          'Solo se puede responder a una publicación.',
          'reply_single',
        );
      }
      let inherited: Visibility = 'public';
      // Al contestar algo privado propio, lo reciben las mismas cuentas.
      let kept: Mention[] = [];
      if (inReplyToId) {
        const parent = await posts.findById(inReplyToId);
        if (!parent || parent.deletedAt) {
          throw new InvalidInputError(
            'La publicación a la que respondes no existe.',
            'reply_target_missing',
          );
        }
        inherited = parent.visibility;
        if (!isOpen(parent.visibility)) kept = parent.mentions;
      }
      let remoteParent: RemoteParent | null = null;
      if (inReplyToRemoteId) {
        if (!deps.remoteParent)
          throw new InvalidInputError('No se puede responder.', 'cannot_reply');
        const { visibility, ...parent } = await deps.remoteParent(inReplyToRemoteId);
        remoteParent = parent;
        inherited = visibility;
      }
      const visibility = input.visibility ?? inherited;
      const contentWarning = normalizeWarning(input.contentWarning);
      const poll = input.poll ? newPoll(input.poll) : null;
      if (poll && files.length) {
        throw new InvalidInputError(
          'Una encuesta no puede llevar archivos.',
          'poll_with_media',
        );
      }
      const { quoteId, quoteRemoteId } = input;
      let quote: PostQuote | null = null;
      if (quoteId || quoteRemoteId) {
        if (!deps.quoted || (quoteId && quoteRemoteId)) {
          throw new InvalidInputError('No se puede citar.', 'cannot_quote');
        }
        // Un mensaje directo no se cita: quien dio permiso no podría verlo.
        if (visibility === 'direct') {
          throw new InvalidInputError(
            'Un mensaje directo no puede citar.',
            'quote_direct',
          );
        }
        quote = await deps.quoted(
          quoteId ? { local: quoteId } : { remote: quoteRemoteId! },
        );
      }
      const post = await posts.insert({
        quote,
        authorId,
        content,
        format: input.format ?? 'plain',
        inReplyToId,
        remoteParent,
        visibility,
        mentions: await mentionsFor(content, remoteParent, visibility, kept),
        tags: extractTags(content),
        contentWarning,
        // Como en Mastodon: lo que lleva aviso es también sensible.
        sensitive: contentWarning !== null || (input.sensitive ?? false),
        attachments: files,
        poll,
      });
      await media.attach(
        files.map((file) => file.id),
        post.id,
      );
      await publisher?.postPublished(post);
      return post;
    },

    /** Cambia texto, archivos y avisos. A qué responde y quién lo ve, no. */
    async edit(
      authorId: string,
      id: string,
      input: string,
      media_?: MediaInput[],
      marks: Marks & { format?: PostFormat | undefined } = {},
    ) {
      const current = await posts.findById(id);
      if (!current || current.deletedAt || current.authorId !== authorId) {
        throw new NotFoundError('No existe la publicación.');
      }
      const files = media_
        ? await attachments(authorId, media_, id)
        : current.attachments;
      const content = normalizeContent(input, files.length > 0, await deps.maxLength?.());
      const same = (a: Attachment[], b: Attachment[]) =>
        a.length === b.length &&
        a.every((x, i) => x.id === b[i]!.id && x.description === b[i]!.description);
      if (current.poll && files.length) {
        throw new InvalidInputError(
          'Una encuesta no puede llevar archivos.',
          'poll_with_media',
        );
      }
      // Lo que no se indica se queda como estaba.
      const contentWarning =
        marks.contentWarning === undefined
          ? current.contentWarning
          : normalizeWarning(marks.contentWarning);
      const sensitive = contentWarning !== null || (marks.sensitive ?? current.sensitive);
      const format = marks.format ?? current.format;
      if (
        content === current.content &&
        format === current.format &&
        same(files, current.attachments) &&
        contentWarning === current.contentWarning &&
        sensitive === current.sensitive
      ) {
        return current;
      }
      const post = await posts.update(id, authorId, {
        content,
        format,
        // En lo privado, editar no quita destinatarios: ya lo recibieron.
        mentions: await mentionsFor(
          content,
          current.remoteParent,
          current.visibility,
          isOpen(current.visibility) ? [] : current.mentions,
        ),
        tags: extractTags(content),
        attachments: files,
        contentWarning,
        sensitive,
        editedAt: new Date(),
      });
      if (!post) throw new NotFoundError('No existe la publicación.');
      const kept = new Set(files.map((file) => file.id));
      await media.attach([...kept], id);
      await media.remove(
        current.attachments.map((file) => file.id).filter((file) => !kept.has(file)),
      );
      await publisher?.postUpdated(post, current.mentions);
      return post;
    },

    /** Paginación por posición: publicar o borrar no desplaza las páginas. */
    async list(limit: number, cursor: string | undefined, filter: PostFilter = {}) {
      const after = cursor ? decodeCursor(cursor) : null;
      // Se pide una de más para saber si hay página siguiente.
      return toPage(await posts.list(limit + 1, after, filter), limit);
    },

    async thread(id: string): Promise<{
      post: Post;
      parent: Post | null;
      replies: Post[];
    }> {
      const post = await posts.findById(id);
      if (!post) throw new NotFoundError('No existe la publicación.');
      if (post.deletedAt) throw new GoneError('La publicación se eliminó.');
      const parent = post.inReplyToId ? await posts.findById(post.inReplyToId) : null;
      return { post, parent, replies: await posts.listReplies(id, REPLIES_LIMIT) };
    },

    async delete(authorId: string, id: string): Promise<void> {
      if (!(await posts.markDeleted(id, authorId))) {
        throw new NotFoundError('No existe la publicación.');
      }
      await media.removeByPost(id);
      const post = await posts.findById(id);
      if (post) await publisher?.postDeleted(post);
    },
  };
}

export type PostUseCases = ReturnType<typeof postUseCases>;
