import type { ReportPublisher } from '../../moderation/application/reports.ts';
import {
  createFederation,
  type Context,
  type KvStore,
  type MessageQueue,
  type RetryPolicy,
} from '@fedify/fedify';
import {
  Accept,
  type Activity,
  Add,
  Announce,
  Create,
  Delete,
  Document,
  Emoji,
  Endpoints,
  Flag,
  Follow,
  Hashtag,
  Image,
  isActor,
  Like,
  Mention,
  Note,
  Person,
  PropertyValue,
  PUBLIC_COLLECTION,
  QuoteAuthorization,
  InteractionPolicy,
  InteractionRule,
  QuoteRequest,
  Question,
  Remove,
  Collection,
  Reject,
  Tombstone,
  Undo,
  Update,
} from '@fedify/vocab';
import { getLogger } from '@logtape/logtape';
import { randomUUID } from 'node:crypto';
import type {
  RemoteAccount,
  RemoteDirectory,
} from '../../accounts/domain/remote-account.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import { isOpen } from '../../posts/domain/visibility.ts';
import type { QuoteUseCases } from '../../posts/application/quotes.ts';
import type { ReactionPublisher } from '../../posts/domain/reaction.ts';
import type {
  Follower,
  FollowerPublisher,
  FollowerRepository,
} from '../../relationships/domain/follower.ts';
import type { FollowPublisher } from '../../relationships/domain/following.ts';
import type { InboundUseCases } from '../application/inbound.ts';
import type { RemoteNotes } from '../application/conversation.ts';
import type { RelayPublisher, RelayRepository } from '../domain/relay.ts';
import type { QuoteStamp } from '../application/inbound.ts';
import { isPublished, toAccountData, toIncomingNote } from './translate.ts';
import type { PollResults } from '../../posts/domain/poll.ts';
import { isClosed } from '../../posts/domain/poll.ts';
import type { VotePublisher } from '../../posts/application/polls.ts';
import { emojiPath, type CustomEmoji } from '../../instance/domain/emoji.ts';
import { usedShortcodes } from '../../../shared/html/emojis.ts';
import { postHtml } from '../../../shared/html/render.ts';
import { escapeHtml, textToHtml } from '../domain/html.ts';
import type {
  ActorProfile,
  ActorSource,
  LocalPost,
  PostSource,
} from '../domain/sources.ts';

const logger = getLogger(['neurea', 'federation']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OUTBOX_PAGE = 20;
export const SOFTWARE_VERSION = '0.18.0';

export interface FederationDependencies {
  origin: string;
  sourceUrl?: string | undefined;
  kv: KvStore;
  queue: MessageQueue;
  actors: ActorSource;
  /** Nombre y descripción, para los directorios del Fediverso. */
  instance: () => Promise<{ name: string; description: string }>;
  posts: PostSource;
  /** Las publicaciones fijadas en el perfil. */
  pinned: () => Promise<LocalPost[]>;
  /** Votos de una encuesta propia. */
  pollResults: (postId: string, options: number) => Promise<PollResults>;
  /** Emoticonos propios: lo que los usa dice dónde está cada imagen. */
  emojis: () => Promise<CustomEmoji[]>;
  followers: FollowerRepository;
  accounts: RemoteAccountRepository;
  inbound: InboundUseCases;
  /** Citas: las que nos piden y las que pedimos. */
  quotes?: Pick<QuoteUseCases, 'requested' | 'find' | 'replied' | 'withdrawn'>;
  relays: RelayRepository;
  keys: { getKeyPairs(accountId: string): Promise<CryptoKeyPair[]> };
  /** Solo para pruebas en local: desactiva la protección SSRF. */
  allowPrivateAddress?: boolean;
  outboxRetryPolicy?: RetryPolicy;
}

/** Lo que distingue el id de una petición de cita del de la publicación. */
const QUOTE_REQUEST = '#quote-request';

const instant = (date: Date) => Temporal.Instant.fromEpochMilliseconds(date.getTime());

export function createActivityPub(deps: FederationDependencies) {
  const { actors, posts, followers, inbound, keys } = deps;
  const federation = createFederation<void>({
    kv: deps.kv,
    queue: deps.queue,
    // El origen fija todos los identificadores: no depende de la petición.
    origin: deps.origin,
    manuallyStartQueue: true,
    ...(deps.allowPrivateAddress && { allowPrivateAddress: true }),
    ...(deps.outboxRetryPolicy && { outboxRetryPolicy: deps.outboxRetryPolicy }),
  });

  const findActor = async (identifier: string): Promise<ActorProfile | null> => {
    const actor = await actors.find();
    return actor?.id === identifier ? actor : null;
  };

  const noteUri = (ctx: Context<void>, post: LocalPost) =>
    ctx.getObjectUri(Note, { identifier: post.authorId, id: post.id });

  /** Los mencionados y el autor de lo que se cita. */
  const named = (post: LocalPost) => {
    const quoted = post.quote?.actorUri;
    return [
      ...new Set([
        ...post.mentions.map((mention) => mention.actorUri),
        ...(quoted ? [quoted] : []),
      ]),
    ];
  };

  const tagBase = new URL('/etiquetas/', deps.origin).href;

  /** `to` y `cc` según quién puede verla. */
  function audience(ctx: Context<void>, post: LocalPost, extra: URL[] = []) {
    const followersUri = ctx.getFollowersUri(post.authorId);
    const to = [...named(post).map((uri) => new URL(uri)), ...extra];
    switch (post.visibility) {
      case 'public':
        return { to: PUBLIC_COLLECTION, ccs: [followersUri, ...to] };
      case 'unlisted':
        return { to: followersUri, ccs: [PUBLIC_COLLECTION, ...to] };
      case 'followers':
        return { to: followersUri, ccs: to };
      case 'direct':
        return { tos: to, ccs: [] };
    }
  }

  /** Las etiquetas `Emoji` de los que aparecen en esos textos. */
  async function emojiTags(...texts: string[]): Promise<Emoji[]> {
    const used = usedShortcodes(...texts);
    if (!used.size) return [];
    return (await deps.emojis())
      .filter((emoji) => used.has(emoji.shortcode))
      .map(
        (emoji) =>
          new Emoji({
            id: new URL(`/api/emojis/${emoji.shortcode}`, deps.origin),
            name: `:${emoji.shortcode}:`,
            updated: instant(emoji.updatedAt),
            icon: new Image({
              url: new URL(emojiPath(emoji), deps.origin),
              mediaType: 'image/webp',
            }),
          }),
      );
  }

  /** Quién puede citarla (FEP-044f). Uno mismo, siempre. */
  async function quotingRules(ctx: Context<void>, post: LocalPost) {
    const self = ctx.getActorUri(post.authorId);
    const policy = isOpen(post.visibility)
      ? ((await actors.find())?.quotePolicy ?? 'nobody')
      : 'nobody';
    const approved =
      policy === 'anyone'
        ? [PUBLIC_COLLECTION]
        : policy === 'followers'
          ? [ctx.getFollowersUri(post.authorId), self]
          : [self];
    return new InteractionPolicy({
      canQuote: new InteractionRule({ automaticApprovals: approved }),
    });
  }

  /** El enlace que ven quienes no entienden de citas; quienes sí, lo ocultan. */
  function quoteFallback({ quote }: LocalPost): string {
    if (!quote) return '';
    const url = escapeHtml(quote.url);
    return `<p class="quote-inline">RE: <a href="${url}" rel="nofollow noopener" target="_blank">${url}</a></p>`;
  }

  const quoteValues = (quote: NonNullable<LocalPost['quote']>) => ({
    quote: new URL(quote.uri),
    quoteUrl: new URL(quote.uri),
    ...(quote.authorizationUri && {
      quoteAuthorization: new URL(quote.authorizationUri),
    }),
  });

  /** Con encuesta es un `Question`, en la misma dirección. */
  async function toNote(ctx: Context<void>, post: LocalPost): Promise<Note> {
    const identifier = post.authorId;
    const replyTarget = post.remoteParent
      ? new URL(post.remoteParent.uri)
      : post.inReplyToId
        ? ctx.getObjectUri(Note, { identifier, id: post.inReplyToId })
        : null;
    const values = {
      id: noteUri(ctx, post),
      url: new URL(`/publicaciones/${post.id}`, deps.origin),
      attribution: ctx.getActorUri(identifier),
      content:
        postHtml(post.content, post.format, { mentions: post.mentions, tagBase }) +
        quoteFallback(post),
      // Denegado el permiso, queda el enlace pero ya no es una cita.
      ...(post.quote && post.quote.state !== 'rejected' && quoteValues(post.quote)),
      tags: [
        ...(await emojiTags(post.content, post.contentWarning ?? '')),
        ...post.mentions.map(
          (mention) =>
            new Mention({
              href: new URL(mention.actorUri),
              name: `@${mention.handle}`,
            }),
        ),
        ...post.tags.map(
          (tag) =>
            new Hashtag({
              href: new URL(encodeURIComponent(tag), tagBase),
              name: `#${tag}`,
            }),
        ),
      ],
      attachments: post.attachments.map(
        (image) =>
          new Document({
            url: new URL(`/api/media/${image.id}`, deps.origin),
            mediaType: image.mediaType ?? 'image/webp',
            name: image.description || null,
            ...(image.width > 0 && { width: image.width, height: image.height }),
          }),
      ),
      // En ActivityPub el aviso viaja como `summary`.
      ...(post.contentWarning && { summary: post.contentWarning }),
      sensitive: post.sensitive,
      published: instant(post.createdAt),
      ...(post.editedAt && { updated: instant(post.editedAt) }),
      ...(replyTarget && { replyTarget }),
      ...audience(ctx, post),
      interactionPolicy: await quotingRules(ctx, post),
    };
    const { poll } = post;
    if (!poll) return new Note(values);
    const results = await deps.pollResults(post.id, poll.options.length);
    const options = poll.options.map(
      (name, i) =>
        new Note({
          name,
          replies: new Collection({ totalItems: results.votes[i] ?? 0 }),
        }),
    );
    const ends = instant(new Date(poll.expiresAt));
    const question = new Question({
      ...values,
      ...(poll.multiple ? { inclusiveOptions: options } : { exclusiveOptions: options }),
      endTime: ends,
      ...(isClosed(poll) && { closed: ends }),
      voters: results.voters,
    });
    // Para Fedify y para quien lo envía es el mismo objeto de la publicación.
    return question as unknown as Note;
  }
  async function toCreate(ctx: Context<void>, post: LocalPost): Promise<Create> {
    return new Create({
      id: new URL('#create', noteUri(ctx, post)),
      actor: ctx.getActorUri(post.authorId),
      object: await toNote(ctx, post),
      published: instant(post.createdAt),
      ...audience(ctx, post),
    });
  }

  /** Un enlace con `rel="me"` permite que otros servidores lo verifiquen. */
  function fieldHtml(value: string) {
    const text = escapeHtml(value);
    return /^https?:\/\/\S+$/i.test(value)
      ? `<a href="${text}" rel="me nofollow noopener" target="_blank">${text}</a>`
      : text;
  }

  async function toPerson(ctx: Context<void>, actor: ActorProfile): Promise<Person> {
    const { id } = actor;
    const pairs = await ctx.getActorKeyPairs(id);
    return new Person({
      id: ctx.getActorUri(id),
      preferredUsername: actor.username,
      name: actor.displayName || actor.username,
      summary: textToHtml(actor.bio),
      tags: await emojiTags(
        actor.displayName,
        actor.bio,
        ...actor.fields.flatMap((field) => [field.name, field.value]),
      ),
      url: new URL(`/@${actor.username}`, deps.origin),
      published: instant(actor.createdAt),
      ...(actor.avatarUpdatedAt && {
        icon: new Image({
          url: new URL(`/api/avatar?v=${actor.avatarUpdatedAt.getTime()}`, deps.origin),
          mediaType: 'image/webp',
        }),
      }),
      ...(actor.headerUpdatedAt && {
        image: new Image({
          url: new URL(`/api/header?v=${actor.headerUpdatedAt.getTime()}`, deps.origin),
          mediaType: 'image/webp',
        }),
      }),
      attachments: actor.fields.map(
        (field) => new PropertyValue({ name: field.name, value: fieldHtml(field.value) }),
      ),
      inbox: ctx.getInboxUri(id),
      outbox: ctx.getOutboxUri(id),
      followers: ctx.getFollowersUri(id),
      featured: ctx.getFeaturedUri(id),
      endpoints: new Endpoints({ sharedInbox: ctx.getInboxUri() }),
      manuallyApprovesFollowers: actor.manuallyApprovesFollowers,
      publicKey: pairs[0]?.cryptographicKey ?? null,
      assertionMethods: pairs.map((pair) => pair.multikey),
    });
  }

  federation
    .setActorDispatcher('/users/{identifier}', async (ctx, identifier) => {
      const actor = await findActor(identifier);
      return actor && toPerson(ctx, actor);
    })
    // acct:usuario@dominio → identificador inmutable.
    .mapHandle(async (_ctx, username) => {
      const actor = await actors.find();
      return actor?.username === username.toLowerCase() ? actor.id : null;
    })
    .setKeyPairsDispatcher(async (_ctx, identifier) =>
      (await findActor(identifier)) ? keys.getKeyPairs(identifier) : [],
    );

  federation.setObjectDispatcher(
    Note,
    '/users/{identifier}/posts/{id}',
    async (ctx, { identifier, id }) => {
      if (!UUID.test(id) || !(await findActor(identifier))) return null;
      const post = await posts.findById(id);
      // Lo privado llega a sus destinatarios al entregarlo; aquí no se sirve.
      if (post?.authorId !== identifier || !isOpen(post.visibility)) return null;
      if (!post.deletedAt) return toNote(ctx, post);
      return new Tombstone({
        id: noteUri(ctx, post),
        formerType: Note,
        deleted: instant(post.deletedAt),
      });
    },
  );

  federation
    .setOutboxDispatcher(
      '/users/{identifier}/outbox',
      async (ctx, identifier, cursor) => {
        if (!(await findActor(identifier))) return null;
        const page = await posts.list(OUTBOX_PAGE, cursor || undefined);
        return {
          items: await Promise.all(page.items.map((post) => toCreate(ctx, post))),
          nextCursor: page.nextCursor,
        };
      },
    )
    .setFirstCursor(() => '')
    .setCounter(async (_ctx, identifier) =>
      (await findActor(identifier)) ? posts.count() : null,
    );

  federation
    .setFollowersDispatcher('/users/{identifier}/followers', async (_ctx, identifier) => {
      if (!(await findActor(identifier))) return null;
      return {
        items: (await followers.list()).map((follower) => ({
          id: new URL(follower.actorUri),
          inboxId: new URL(follower.inboxUri),
          endpoints: follower.sharedInboxUri
            ? { sharedInbox: new URL(follower.sharedInboxUri) }
            : null,
        })),
      };
    })
    .setCounter(async (_ctx, identifier) =>
      (await findActor(identifier)) ? followers.count() : null,
    );

  federation.setFeaturedDispatcher(
    '/users/{identifier}/featured',
    async (ctx, identifier) => {
      if (!(await findActor(identifier))) return null;
      const open = (await deps.pinned()).filter((post) => isOpen(post.visibility));
      return { items: await Promise.all(open.map((post) => toNote(ctx, post))) };
    },
  );

  /** Quien firma la actividad, si no está bloqueado. Antes de descargar nada. */
  async function sender(activity: Activity): Promise<string | null> {
    const uri = activity.actorId?.href;
    return uri && !(await inbound.isBlocked(uri)) ? uri : null;
  }

  const loader = (ctx: Context<void>, activity: Activity) => async () => {
    const actor = await activity.getActor(ctx);
    return actor ? toAccountData(ctx, actor) : null;
  };

  const localId = async () => (await actors.find())?.id ?? null;

  /** El id de la publicación propia a la que apunta una IRI. */
  async function ownPostId(ctx: Context<void>, uri: URL | null): Promise<string | null> {
    const parsed = ctx.parseUri(uri);
    if (parsed?.type !== 'object') return null;
    const { identifier, id } = parsed.values;
    return identifier === (await localId()) && id && UUID.test(id) ? id : null;
  }

  /** La publicación propia que contestan, si lo contestado es pedir una cita. */
  async function quoteAnswered(
    ctx: Context<void>,
    actorUri: string,
    requestUri: URL,
    stampUri: string | null,
  ): Promise<boolean> {
    if (requestUri.hash !== QUOTE_REQUEST) return false;
    const post = new URL(requestUri);
    post.hash = '';
    const postId = await ownPostId(ctx, post);
    if (postId) await deps.quotes?.replied(actorUri, postId, stampUri);
    return true;
  }

  async function noteOf(ctx: Context<void>, activity: Activity) {
    const actorUri = await sender(activity);
    if (!actorUri) return null;
    const object = await activity.getObject(ctx);
    if (!isPublished(object)) return null;
    const note = await toIncomingNote(ctx, object, await localId());
    return note && { actorUri, note };
  }

  /** Solo puede contestar a una suscripción el servidor al que se envió. */
  async function relayAnswered(
    actorUri: string,
    followUri: string,
    state: 'accepted' | 'rejected',
  ): Promise<boolean> {
    const relay = await deps.relays.findByFollowUri(followUri);
    if (!relay) return false;
    if (new URL(relay.inboxUri).origin === new URL(actorUri).origin) {
      await deps.relays.answer(relay.id, state, actorUri);
    }
    return true;
  }

  const isRelay = async (actorUri: string) =>
    (await deps.relays.list()).some(
      (relay) => relay.state === 'accepted' && relay.actorUri === actorUri,
    );

  /** Hay relays que solo anuncian la dirección: se pide al servidor de origen. */
  async function importRelayed(uri: string): Promise<void> {
    if (await inbound.has(uri)) return;
    const found = await remoteNotes.fetch(uri);
    if (found) await inbound.imported(found.note, found.loadAuthor);
  }

  federation.setObjectDispatcher(
    QuoteAuthorization,
    '/users/{identifier}/quotes/{id}',
    async (ctx, { identifier, id }) => {
      if (!UUID.test(id) || !(await findActor(identifier))) return null;
      const found = await deps.quotes?.find(id);
      if (found?.authorId !== identifier) return null;
      return new QuoteAuthorization({
        id: ctx.getObjectUri(QuoteAuthorization, { identifier, id }),
        attribution: ctx.getActorUri(identifier),
        interactingObject: new URL(found.quotingUri),
        interactionTarget: ctx.getObjectUri(Note, { identifier, id: found.postId }),
      });
    },
  );

  federation
    .setInboxListeners('/users/{identifier}/inbox', '/inbox')
    // En el buzón compartido, las consultas remotas se firman con la cuenta local.
    .setSharedKeyDispatcher(async () => {
      const actor = await actors.find();
      return actor ? { identifier: actor.id } : null;
    })
    .on(Follow, async (ctx, follow) => {
      const target = ctx.parseUri(follow.objectId);
      if (target?.type !== 'actor' || !(await findActor(target.identifier))) return;
      if (!(await sender(follow))) return;
      const remote = await follow.getActor(ctx);
      if (!remote) return;
      const data = await toAccountData(ctx, remote);
      if (!data || !(await inbound.followReceived(data, follow.id?.href ?? null))) {
        return;
      }
      await ctx.sendActivity(
        { identifier: target.identifier },
        remote,
        new Accept({
          id: new URL(
            `#accepts/${encodeURIComponent(follow.id?.href ?? data.actorUri)}`,
            ctx.getActorUri(target.identifier),
          ),
          actor: ctx.getActorUri(target.identifier),
          object: follow,
        }),
      );
    })
    .on(Accept, async (ctx, accept) => {
      const actorUri = await sender(accept);
      if (actorUri && accept.objectId) {
        const stamp = accept.resultId?.href ?? null;
        // Sin permiso no hay nada que anotar: la cita sigue pendiente.
        if (accept.objectId.hash === QUOTE_REQUEST && !stamp) return;
        if (await quoteAnswered(ctx, actorUri, accept.objectId, stamp)) return;
        if (await relayAnswered(actorUri, accept.objectId.href, 'accepted')) return;
        await inbound.followAnswered(actorUri, accept.objectId.href, true);
      }
    })
    .on(Reject, async (ctx, reject) => {
      const actorUri = await sender(reject);
      if (actorUri && reject.objectId) {
        if (await quoteAnswered(ctx, actorUri, reject.objectId, null)) return;
        if (await relayAnswered(actorUri, reject.objectId.href, 'rejected')) return;
        await inbound.followAnswered(actorUri, reject.objectId.href, false);
      }
    })
    .on(QuoteRequest, async (ctx, request) => {
      const actorUri = await sender(request);
      const { id, objectId, instrumentId } = request;
      const actor = await localId();
      if (!actorUri || !actor || !id || !objectId || !instrumentId) return;
      // Nadie pide permiso para la publicación de otro servidor.
      if (instrumentId.origin !== new URL(actorUri).origin) return;
      if ((await ownPostId(ctx, objectId)) === null) return;
      const requester = await request.getActor(ctx);
      if (!requester) return;
      const stamp = await deps.quotes?.requested(
        actorUri,
        objectId.href,
        instrumentId.href,
      );
      const values = {
        id: new URL(
          `#quote-answers/${encodeURIComponent(id.href)}`,
          ctx.getActorUri(actor),
        ),
        actor: ctx.getActorUri(actor),
        object: new QuoteRequest({
          id,
          actor: new URL(actorUri),
          object: objectId,
          instrument: instrumentId,
        }),
      };
      await ctx.sendActivity(
        { identifier: actor },
        requester,
        stamp ? new Accept({ ...values, result: new URL(stamp) }) : new Reject(values),
      );
    })
    .on(Like, async (ctx, like) => {
      const actorUri = await sender(like);
      const postId = await ownPostId(ctx, like.objectId);
      if (actorUri && postId) {
        await inbound.liked(actorUri, postId, loader(ctx, like));
      }
    })
    .on(Announce, async (ctx, announce) => {
      const actorUri = await sender(announce);
      const { id, objectId } = announce;
      if (!actorUri || !id || !objectId) return;
      // Un relay solo reparte: ni es una republicación ni genera avisos.
      if (await isRelay(actorUri)) {
        await importRelayed(objectId.href);
        return;
      }
      const own = await ownPostId(ctx, objectId);
      if (own) {
        await inbound.ownPostBoosted(actorUri, own, loader(ctx, announce));
        return;
      }
      if (!(await inbound.wantsBoostFrom(actorUri))) return;
      // A un dominio bloqueado no se le pide nada.
      if (await inbound.isBlocked(objectId.href)) return;
      const object = await announce.getObject(ctx);
      if (!isPublished(object)) return;
      const note = await toIncomingNote(ctx, object, null);
      if (!note) return;
      await inbound.boosted(
        actorUri,
        {
          uri: id.href,
          published: announce.published
            ? new Date(announce.published.epochMilliseconds)
            : null,
        },
        note,
        async () => {
          const author = await object.getAttribution(ctx);
          return isActor(author) ? toAccountData(ctx, author) : null;
        },
      );
    })
    .on(Undo, async (ctx, undo) => {
      const actorUri = await sender(undo);
      if (!actorUri || !undo.objectId) return;
      const object = await undo.getObject({ ...ctx, suppressError: true });
      // Solo se puede deshacer lo propio.
      const undoable =
        object instanceof Follow || object instanceof Like || object instanceof Announce;
      if (undoable && object.actorId?.href !== actorUri) return;
      if (object instanceof Follow) await inbound.followUndone(actorUri);
      else if (object instanceof Like) {
        const postId = await ownPostId(ctx, object.objectId);
        if (postId) await inbound.likeUndone(actorUri, postId);
      } else if (object instanceof Announce) {
        const postId = await ownPostId(ctx, object.objectId);
        await inbound.boostUndone(actorUri, undo.objectId.href, postId);
      }
    })
    .on(Create, async (ctx, create) => {
      const received = await noteOf(ctx, create);
      if (received) {
        await inbound.noteCreated(received.actorUri, received.note, loader(ctx, create));
      }
    })
    .on(Update, async (ctx, update) => {
      const actorUri = await sender(update);
      if (!actorUri) return;
      const object = await update.getObject(ctx);
      if (isActor(object)) {
        // Cada cuenta solo puede actualizarse a sí misma.
        if (object.id?.href !== actorUri) return;
        const data = await toAccountData(ctx, object);
        if (data) await inbound.accountUpdated(data);
        return;
      }
      const received = await noteOf(ctx, update);
      if (received) await inbound.noteUpdated(received.actorUri, received.note);
    })
    .on(Delete, async (_ctx, activity) => {
      const { actorId, objectId } = activity;
      if (!actorId || !objectId) return;
      // Los borrados se atienden también de quien está bloqueado: solo quitan datos.
      if (actorId.href === objectId.href) await inbound.accountDeleted(actorId.href);
      else {
        await inbound.noteDeleted(actorId.href, objectId.href);
        // Borrar el permiso de una cita es retirarlo.
        await inbound.quoteRevoked(actorId.href, objectId.href);
        await deps.quotes?.withdrawn(actorId.href, objectId.href);
      }
    })
    .onError((_ctx, error) => {
      logger.error('Error al procesar una actividad entrante: {error}', { error });
    });

  // Para que otros servidores sepan adónde mandar a quien quiere seguir desde aquí.
  federation.setWebFingerLinksDispatcher(() => [
    {
      rel: 'http://ostatus.org/schema/1.0/subscribe',
      template: `${deps.origin}/authorize_interaction?uri={uri}`,
    },
  ]);

  federation.setNodeInfoDispatcher('/nodeinfo/2.1', async () => ({
    software: {
      name: 'neurea',
      version: SOFTWARE_VERSION,
      ...(deps.sourceUrl && { repository: new URL(deps.sourceUrl) }),
    },
    protocols: ['activitypub'],
    usage: {
      users: { total: 1, activeMonth: 1, activeHalfyear: 1 },
      localPosts: await posts.count(),
      localComments: 0,
    },
    metadata: await deps.instance().then(({ name, description }) => ({
      nodeName: name,
      nodeDescription: description,
    })),
  }));

  /** Envíos a los seguidores y mencionados. Van a la cola: no se espera. */
  async function broadcast(
    identifier: string,
    orderingKey: string,
    build: (
      ctx: Context<void>,
    ) => Promise<Create | Delete | Update | Announce | Undo | Add | Remove>,
    others: string[] = [],
    toFollowers = true,
    toRelays = false,
  ): Promise<void> {
    try {
      const ctx = federation.createContext(new URL(deps.origin));
      const activity = await build(ctx);
      // Mismo objeto, mismo orden: un Delete no adelanta a su Create.
      const options = { preferSharedInbox: true, orderingKey };
      if (toFollowers) {
        await ctx.sendActivity({ identifier }, 'followers', activity, options);
      }

      // A quien ya lo recibe como seguidor no se le envía dos veces.
      const reached = new Set(
        toFollowers ? (await followers.list()).map((f) => f.actorUri) : [],
      );
      const extra: string[] = [];
      for (const uri of others) {
        if (!reached.has(uri) && !(await inbound.isBlocked(uri))) extra.push(uri);
      }
      const recipients = (await deps.accounts.findByActorUris(extra)).map(recipient);
      if (recipients.length) {
        await ctx.sendActivity({ identifier }, recipients, activity, options);
      }

      const relays = toRelays ? await deps.relays.list() : [];
      const subscribed = relays
        .filter((relay) => relay.state === 'accepted')
        .map(relayRecipient);
      if (subscribed.length) {
        await ctx.sendActivity({ identifier }, subscribed, activity, {
          orderingKey,
        });
      }
    } catch (error) {
      // La operación local ya está hecha; no se deshace por un fallo al encolar.
      logger.error('No se pudo encolar la actividad: {error}', { error });
    }
  }

  const votePublisher: VotePublisher = {
    async vote(post, author, options) {
      const { ctx, identifier, actorUri } = await localContext();
      const to = new URL(author.actorUri);
      for (const [i, name] of options.entries()) {
        const id = new URL(`/users/${identifier}/votes/${post.id}-${i}`, deps.origin);
        const note = new Note({
          id,
          attribution: actorUri,
          name,
          replyTarget: new URL(post.uri),
          to,
        });
        await ctx.sendActivity(
          { identifier },
          recipient(author),
          new Create({ id: new URL('#create', id), actor: actorUri, object: note, to }),
        );
      }
    },
  };

  /** Fijar o quitar: se añade o se saca de la colección del perfil. */
  const featuredChanged = (post: LocalPost, pinned: boolean) =>
    broadcast(post.authorId, post.id, async (ctx) => {
      const Change = pinned ? Add : Remove;
      return new Change({
        id: new URL(`#featured/${randomUUID()}`, noteUri(ctx, post)),
        actor: ctx.getActorUri(post.authorId),
        object: noteUri(ctx, post),
        target: ctx.getFeaturedUri(post.authorId),
        to: PUBLIC_COLLECTION,
        cc: ctx.getFollowersUri(post.authorId),
      });
    });

  const publisher = {
    postPinned: (post: LocalPost) => featuredChanged(post, true),
    postUnpinned: (post: LocalPost) => featuredChanged(post, false),
    /** Los resultados, a los seguidores y a quien ha votado. */
    pollUpdated: (post: LocalPost, voters: string[]) =>
      broadcast(
        post.authorId,
        post.id,
        async (ctx) => {
          const uri = noteUri(ctx, post);
          return new Update({
            id: new URL(`#polls/${Date.now()}`, uri),
            actor: ctx.getActorUri(post.authorId),
            object: await toNote(ctx, post),
            ...audience(ctx, post),
          });
        },
        [...new Set([...named(post), ...voters])],
        post.visibility !== 'direct',
      ),
    async postPublished(post: LocalPost) {
      await broadcast(
        post.authorId,
        post.id,
        async (ctx) => toCreate(ctx, post),
        named(post),
        post.visibility !== 'direct',
        post.visibility === 'public',
      );
      await requestQuote(post);
    },
    /** Han contestado a la cita: se vuelve a enviar, sin contar como edición. */
    quoteChanged: (post: LocalPost) =>
      broadcast(
        post.authorId,
        post.id,
        async (ctx) =>
          new Update({
            id: new URL(`#quote-updates/${randomUUID()}`, noteUri(ctx, post)),
            actor: ctx.getActorUri(post.authorId),
            object: await toNote(ctx, post),
            ...audience(ctx, post),
          }),
        named(post),
        post.visibility !== 'direct',
        post.visibility === 'public',
      ),
    postUpdated: (post: LocalPost, previous: LocalPost['mentions']) => {
      // Si es privada, quien deja de estar mencionado no recibe el texto nuevo.
      const before = isOpen(post.visibility) ? previous.map((m) => m.actorUri) : [];
      const everyone = new Set([...before, ...named(post)]);
      return broadcast(
        post.authorId,
        post.id,
        async (ctx) => {
          const uri = noteUri(ctx, post);
          return new Update({
            id: new URL(`#updates/${post.editedAt?.getTime()}`, uri),
            actor: ctx.getActorUri(post.authorId),
            object: await toNote(ctx, post),
            ...audience(
              ctx,
              post,
              before.map((actor) => new URL(actor)),
            ),
          });
        },
        [...everyone],
        post.visibility !== 'direct',
        post.visibility === 'public',
      );
    },
    postDeleted: (post: LocalPost) =>
      broadcast(
        post.authorId,
        post.id,
        async (ctx) => {
          const uri = noteUri(ctx, post);
          return new Delete({
            id: new URL('#delete', uri),
            actor: ctx.getActorUri(post.authorId),
            object: new Tombstone({ id: uri }),
            ...audience(ctx, post),
          });
        },
        named(post),
        post.visibility !== 'direct',
        post.visibility === 'public',
      ),
    async profileChanged(): Promise<void> {
      const actor = await actors.find();
      if (!actor) return;
      await broadcast(actor.id, actor.id, async (ctx) => {
        const uri = ctx.getActorUri(actor.id);
        return new Update({
          id: new URL(`#updates/${Date.now()}`, uri),
          actor: uri,
          object: await toPerson(ctx, actor),
          to: PUBLIC_COLLECTION,
        });
      });
    },
  };

  /** Pide permiso para citar, con la publicación que cita dentro. */
  async function requestQuote(post: LocalPost): Promise<void> {
    const { quote } = post;
    if (quote?.state !== 'pending' || !quote.actorUri) return;
    try {
      const account = await deps.accounts.findByActorUri(quote.actorUri);
      if (!account) return;
      const { ctx, identifier, actorUri } = await localContext();
      await ctx.sendActivity(
        { identifier },
        recipient(account),
        new QuoteRequest({
          id: new URL(QUOTE_REQUEST, noteUri(ctx, post)),
          actor: actorUri,
          object: new URL(quote.uri),
          instrument: await toNote(ctx, post),
        }),
        { orderingKey: post.id },
      );
    } catch (error) {
      logger.error('No se pudo pedir permiso para citar: {error}', { error });
    }
  }

  async function localContext() {
    const actor = await actors.find();
    if (!actor) throw new Error('Todavía no hay cuenta local.');
    const ctx = federation.createContext(new URL(deps.origin));
    return { ctx, identifier: actor.id, actorUri: ctx.getActorUri(actor.id) };
  }

  const directory: RemoteDirectory = {
    async lookup(query) {
      const { ctx, identifier } = await localContext();
      // Firmada: algunos servidores no responden a consultas anónimas.
      const documentLoader = await ctx.getDocumentLoader({ identifier });
      const found = await ctx.lookupObject('handle' in query ? query.handle : query.url, {
        documentLoader,
      });
      if (!isActor(found) || found.id?.origin === new URL(deps.origin).origin)
        return null;
      return toAccountData(ctx, found);
    },
  };

  /** Pide una publicación a su servidor. Firmado con la cuenta local. */
  const remoteNotes: RemoteNotes = {
    async fetch(uri, { fresh = false } = {}) {
      if (!URL.canParse(uri) || (await inbound.isBlocked(uri))) return null;
      const { origin } = new URL(uri);
      if (origin === new URL(deps.origin).origin) return null;
      const { ctx, identifier } = await localContext();
      const documentLoader = await ctx.getDocumentLoader({ identifier });
      const options = { documentLoader, suppressError: true };
      // Algunos servidores sirven desde una caché la versión anterior a una edición;
      // una dirección distinta la esquiva.
      const target = new URL(uri);
      if (fresh) target.searchParams.set('_', String(Date.now()));
      const object = await ctx
        .lookupObject(target.href, { documentLoader, signal: AbortSignal.timeout(5000) })
        .catch(() => null);
      if (!isPublished(object) || object.id?.origin !== origin) return null;
      const note = await toIncomingNote(ctx, object, await localId());
      if (!note) return null;
      return {
        note,
        loadAuthor: async () => {
          const author = await object.getAttribution(options);
          return isActor(author) ? toAccountData(ctx, author) : null;
        },
        async replyUris(limit: number) {
          const found: string[] = [];
          try {
            const replies = await object.getReplies(options);
            if (!replies) return found;
            for await (const item of ctx.traverseCollection(replies, options)) {
              if (item.id) found.push(item.id.href);
              if (found.length >= limit) break;
            }
          } catch {
            // Lo que no se pueda leer se queda fuera de la conversación.
          }
          return found;
        },
      };
    },
  };

  /** Se retira un permiso: lo saben quien citó y quienes nos siguen. */
  async function quoteRevoked(authorId: string, stampUri: string, quoter: string) {
    const ctx = federation.createContext(new URL(deps.origin));
    const actorUri = ctx.getActorUri(authorId);
    const activity = new Delete({
      id: new URL(`#quote-revocations/${randomUUID()}`, actorUri),
      actor: actorUri,
      object: new URL(stampUri),
      to: PUBLIC_COLLECTION,
    });
    const account = await deps.accounts.findByActorUri(quoter);
    if (account) {
      await ctx.sendActivity({ identifier: authorId }, recipient(account), activity);
    }
    await ctx.sendActivity({ identifier: authorId }, 'followers', activity);
  }

  /** El permiso para citar, pedido a quien lo concede. */
  async function quoteStamp(uri: string): Promise<QuoteStamp | null> {
    if (!URL.canParse(uri) || (await inbound.isBlocked(uri))) return null;
    const { ctx, identifier } = await localContext();
    const documentLoader = await ctx.getDocumentLoader({ identifier });
    const object = await ctx
      .lookupObject(uri, { documentLoader, signal: AbortSignal.timeout(5000) })
      .catch(() => null);
    if (!(object instanceof QuoteAuthorization) || !object.id) return null;
    return {
      id: object.id.href,
      attributedTo: object.attributionId?.href ?? null,
      interactingObject: object.interactingObjectId?.href ?? null,
      interactionTarget: object.interactionTargetId?.href ?? null,
    };
  }

  const recipient = (account: RemoteAccount) => ({
    id: new URL(account.actorUri),
    inboxId: new URL(account.inboxUri),
  });

  const reportPublisher: ReportPublisher = {
    async report(account, comment) {
      const { ctx, identifier, actorUri } = await localContext();
      // Sin destinatarios públicos ni seguidores: solo le llega a su servidor.
      await ctx.sendActivity(
        { identifier },
        recipient(account),
        new Flag({
          id: new URL(`#reports/${randomUUID()}`, actorUri),
          actor: actorUri,
          object: new URL(account.actorUri),
          content: comment,
        }),
      );
    },
  };

  const relayRecipient = (relay: { inboxUri: string; actorUri: string | null }) => ({
    id: new URL(relay.actorUri ?? relay.inboxUri),
    inboxId: new URL(relay.inboxUri),
  });

  /** Como Mastodon: se sigue a «todo lo público» en la bandeja del relay. */
  async function relayFollow(followUri: string) {
    const { actorUri } = await localContext();
    return new Follow({
      id: new URL(followUri),
      actor: actorUri,
      object: PUBLIC_COLLECTION,
    });
  }

  const relayPublisher: RelayPublisher = {
    async createFollowUri() {
      const { actorUri } = await localContext();
      return new URL(`#relays/${randomUUID()}`, actorUri).href;
    },
    async subscribe(relay) {
      const { ctx, identifier } = await localContext();
      await ctx.sendActivity(
        { identifier },
        relayRecipient(relay),
        await relayFollow(relay.followUri),
        { orderingKey: relay.inboxUri },
      );
    },
    async unsubscribe(relay) {
      const { ctx, identifier, actorUri } = await localContext();
      await ctx.sendActivity(
        { identifier },
        relayRecipient(relay),
        new Undo({
          id: new URL(`${relay.followUri}-undo`),
          actor: actorUri,
          object: await relayFollow(relay.followUri),
        }),
        { orderingKey: relay.inboxUri },
      );
    },
  };

  const followPublisher: FollowPublisher = {
    async createFollowUri() {
      const { actorUri } = await localContext();
      return new URL(`#follows/${randomUUID()}`, actorUri).href;
    },
    async follow(account, followUri) {
      const { ctx, identifier, actorUri } = await localContext();
      await ctx.sendActivity(
        { identifier },
        recipient(account),
        new Follow({
          id: new URL(followUri),
          actor: actorUri,
          object: new URL(account.actorUri),
        }),
        { orderingKey: account.actorUri },
      );
    },
    async unfollow(account, followUri) {
      const { ctx, identifier, actorUri } = await localContext();
      await ctx.sendActivity(
        { identifier },
        recipient(account),
        new Undo({
          id: new URL(`${followUri}-undo`),
          actor: actorUri,
          object: new Follow({
            id: new URL(followUri),
            actor: actorUri,
            object: new URL(account.actorUri),
          }),
        }),
        { orderingKey: account.actorUri },
      );
    },
  };

  async function toReaction(
    reaction: Parameters<ReactionPublisher['react']>[0],
    post: Parameters<ReactionPublisher['react']>[1],
    author: RemoteAccount,
  ) {
    const { actorUri, identifier, ctx } = await localContext();
    const values = { id: new URL(reaction.activityUri), actor: actorUri };
    const object = new URL(post.uri);
    const activity =
      reaction.kind === 'like'
        ? new Like({ ...values, object })
        : new Announce({
            ...values,
            object,
            to: PUBLIC_COLLECTION,
            ccs: [ctx.getFollowersUri(identifier), new URL(author.actorUri)],
          });
    return { ctx, identifier, actorUri, activity };
  }

  /** Un favorito va al autor; una republicación, además, a los seguidores. */
  async function deliver(
    kind: 'like' | 'boost',
    author: RemoteAccount,
    identifier: string,
    orderingKey: string,
    activity: Like | Announce | Undo,
  ) {
    if (kind === 'boost') {
      await broadcast(identifier, orderingKey, async () => activity as Announce, [
        author.actorUri,
      ]);
      return;
    }
    const ctx = federation.createContext(new URL(deps.origin));
    await ctx.sendActivity({ identifier }, recipient(author), activity, { orderingKey });
  }

  async function answerFollow(type: typeof Accept | typeof Reject, follower: Follower) {
    const { ctx, identifier, actorUri } = await localContext();
    const followUri = follower.followUri;
    const kind = type === Accept ? 'accepts' : 'rejects';
    await ctx.sendActivity(
      { identifier },
      { id: new URL(follower.actorUri), inboxId: new URL(follower.inboxUri) },
      new type({
        id: new URL(`#${kind}/${randomUUID()}`, actorUri),
        actor: actorUri,
        object: new Follow({
          ...(followUri && { id: new URL(followUri) }),
          actor: new URL(follower.actorUri),
          object: actorUri,
        }),
      }),
      { orderingKey: follower.actorUri },
    );
  }

  const followerPublisher: FollowerPublisher = {
    accept: (follower) => answerFollow(Accept, follower),
    reject: (follower) => answerFollow(Reject, follower),
  };

  const reactionPublisher: ReactionPublisher = {
    async createActivityUri(kind) {
      const { actorUri } = await localContext();
      return new URL(`#${kind}s/${randomUUID()}`, actorUri).href;
    },
    async react(reaction, post, author) {
      const { identifier, activity } = await toReaction(reaction, post, author);
      await deliver(reaction.kind, author, identifier, reaction.activityUri, activity);
    },
    async undo(reaction, post, author) {
      const { identifier, actorUri, activity } = await toReaction(reaction, post, author);
      const undo = new Undo({
        id: new URL(`${reaction.activityUri}-undo`),
        actor: actorUri,
        object: activity,
        ...(reaction.kind === 'boost' && { to: PUBLIC_COLLECTION }),
      });
      await deliver(reaction.kind, author, identifier, reaction.activityUri, undo);
    },
  };

  return {
    federation,
    publisher,
    votePublisher,
    directory,
    remoteNotes,
    quoteStamp,
    quoteRevoked,
    relayPublisher,
    followPublisher,
    followerPublisher,
    reactionPublisher,
    reportPublisher,
  };
}
