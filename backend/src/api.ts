import { getLogger } from '@logtape/logtape';
import cookiePlugin from '@fastify/cookie';
import type { KvStore, MessageQueue, RetryPolicy } from '@fedify/fedify';
import type { FastifyPluginAsync } from 'fastify';
import { searchAccount } from './modules/accounts/application/search.ts';
import { presentAccount } from './modules/accounts/http/present.ts';
import { drizzleRemoteAccountRepository } from './modules/accounts/infrastructure/drizzle-remote-account-repository.ts';
import { inboundUseCases } from './modules/federation/application/inbound.ts';
import { actorKeyStore } from './modules/federation/infrastructure/actor-keys.ts';
import { createActivityPub } from './modules/federation/infrastructure/federation.ts';
import { federationPlugin } from './modules/federation/http/plugin.ts';
import { identityRoutes } from './modules/identity/http/routes.ts';
import { sessionGuard } from './modules/identity/http/session-guard.ts';
import { linkVerifier } from './modules/identity/infrastructure/link-verifier.ts';
import { createIdentityServices } from './modules/identity/infrastructure/identity-services.ts';
import {
  ICON_BACKGROUND,
  renderIcon,
} from './modules/instance/infrastructure/sharp-icons.ts';
import { aboutRoutes } from './modules/instance/http/about-routes.ts';
import { SOFTWARE_VERSION } from './modules/federation/infrastructure/federation.ts';
import { pageHtml } from './shared/html/render.ts';
import { emojiUseCases } from './modules/instance/application/emojis.ts';
import { emojiPath, MAX_EMOJI_BYTES } from './modules/instance/domain/emoji.ts';
import { emojiRoutes } from './modules/instance/http/emoji-routes.ts';
import { drizzleEmojiRepository } from './modules/instance/infrastructure/drizzle-emoji-repository.ts';
import {
  postUseCases,
  type QuoteTarget,
  REPLIES_LIMIT,
} from './modules/posts/application/posts.ts';
import type { PostQuote } from './modules/posts/domain/quote.ts';
import type { FetchedCard } from './modules/posts/domain/link-card.ts';
import { linkCardUseCases, presentCard } from './modules/posts/application/link-cards.ts';
import { drizzleLinkCardRepository } from './modules/posts/infrastructure/drizzle-link-card-repository.ts';
import { linkCardFetcher } from './modules/posts/infrastructure/fetch-link-card.ts';
import { linkCardRoutes } from './modules/posts/http/link-card-routes.ts';
import { cardLink, postRoutes, presentPost } from './modules/posts/http/routes.ts';
import { quoteUseCases } from './modules/posts/application/quotes.ts';
import { drizzleQuoteRepository } from './modules/posts/infrastructure/drizzle-quote-repository.ts';
import { quoteRoutes } from './modules/posts/http/quote-routes.ts';
import { isOpen } from './modules/posts/domain/visibility.ts';
import { drizzleRemotePostRepository } from './modules/posts/infrastructure/drizzle-remote-post-repository.ts';
import { drizzlePostRepository } from './modules/posts/infrastructure/drizzle-post-repository.ts';
import { drizzleFollowerRepository } from './modules/relationships/infrastructure/drizzle-follower-repository.ts';
import { followingUseCases } from './modules/relationships/application/following.ts';
import { relationshipRoutes } from './modules/relationships/http/routes.ts';
import { drizzleFollowingRepository } from './modules/relationships/infrastructure/drizzle-following-repository.ts';
import { conversationUseCases } from './modules/federation/application/conversation.ts';
import { listUseCases } from './modules/relationships/application/lists.ts';
import { drizzleListRepository } from './modules/relationships/infrastructure/drizzle-list-repository.ts';
import { followedTagUseCases } from './modules/timeline/application/followed-tags.ts';
import { discoveryRoutes } from './modules/timeline/http/discovery-routes.ts';
import { drizzleFollowedTagRepository } from './modules/timeline/infrastructure/drizzle-followed-tag-repository.ts';
import { mastodonTagFeed } from './modules/timeline/infrastructure/mastodon-tag-feed.ts';
import { mergedTimeline } from './modules/timeline/application/timeline.ts';
import { type TimelineEntry, timelineRoutes } from './modules/timeline/http/routes.ts';
import { moderationUseCases } from './modules/moderation/application/moderation.ts';
import { filterUseCases } from './modules/moderation/application/filters.ts';
import { filterRoutes } from './modules/moderation/http/filter-routes.ts';
import { threadUseCases } from './modules/moderation/application/threads.ts';
import { threadRoutes } from './modules/moderation/http/thread-routes.ts';
import { drizzleMutedThreadRepository } from './modules/moderation/infrastructure/drizzle-muted-thread-repository.ts';
import { drizzleFilterRepository } from './modules/moderation/infrastructure/drizzle-filter-repository.ts';
import { moderationRoutes } from './modules/moderation/http/routes.ts';
import { drizzleBlockRepository } from './modules/moderation/infrastructure/drizzle-block-repository.ts';
import type {
  Notification,
  NotificationData,
} from './modules/notifications/domain/notification.ts';
import { notificationRoutes } from './modules/notifications/http/routes.ts';
import { pushUseCases } from './modules/notifications/application/push.ts';
import { pushRoutes } from './modules/notifications/http/push-routes.ts';
import { drizzlePushRepository } from './modules/notifications/infrastructure/drizzle-push-repository.ts';
import { webPushSender } from './modules/notifications/infrastructure/web-push-sender.ts';
import { drizzleNotificationRepository } from './modules/notifications/infrastructure/drizzle-notification-repository.ts';
import { instanceUseCases } from './modules/instance/application/settings.ts';
import { instanceRoutes } from './modules/instance/http/routes.ts';
import { drizzleSettingsRepository } from './modules/instance/infrastructure/drizzle-settings-repository.ts';
import { followerUseCases } from './modules/relationships/application/followers.ts';
import { mediaUseCases } from './modules/posts/application/media.ts';
import { bookmarkUseCases } from './modules/posts/application/bookmarks.ts';
import { drizzleBookmarkRepository } from './modules/posts/infrastructure/drizzle-bookmark-repository.ts';
import { bookmarkRoutes } from './modules/posts/http/bookmark-routes.ts';
import { pinUseCases } from './modules/posts/application/pins.ts';
import { drizzlePinRepository } from './modules/posts/infrastructure/drizzle-pin-repository.ts';
import { pinRoutes } from './modules/posts/http/pin-routes.ts';
import { pollUseCases } from './modules/posts/application/polls.ts';
import { drizzlePollRepository } from './modules/posts/infrastructure/drizzle-poll-repository.ts';
import { pollRoutes } from './modules/posts/http/poll-routes.ts';
import { refreshRoutes } from './modules/posts/http/refresh-routes.ts';
import { reactionUseCases } from './modules/posts/application/reactions.ts';
import type { Post, RemoteParent } from './modules/posts/domain/post.ts';
import type { AvCleaner } from './modules/posts/domain/media.ts';
import { mediaRoutes } from './modules/posts/http/media-routes.ts';
import { cleanWithFfmpeg } from './modules/posts/infrastructure/ffmpeg.ts';
import { drizzleMediaRepository } from './modules/posts/infrastructure/drizzle-media-repository.ts';
import { extractHandles, type Mention } from './modules/posts/domain/mention.ts';
import { reactionRoutes } from './modules/posts/http/reaction-routes.ts';
import { drizzleBoostRepository } from './modules/posts/infrastructure/drizzle-boost-repository.ts';
import { drizzleReactionRepository } from './modules/posts/infrastructure/drizzle-reaction-repository.ts';
import {
  type OwnQuoted,
  remotePresenter,
} from './modules/timeline/http/remote-entries.ts';
import type { Database } from './shared/db/client.ts';
import { oauthUseCases } from './modules/mastodon/application/oauth.ts';
import { mastodonClientRoutes } from './modules/mastodon/http/client-routes.ts';
import {
  oauthPublicRoutes,
  oauthSessionRoutes,
} from './modules/mastodon/http/oauth-routes.ts';
import { mastodonSource } from './modules/mastodon/http/source.ts';
import { appPushUseCases } from './modules/mastodon/application/app-push.ts';
import { drizzleAppPushRepository } from './modules/mastodon/infrastructure/drizzle-app-push-repository.ts';
import { drizzleMarkerRepository } from './modules/mastodon/infrastructure/drizzle-marker-repository.ts';
import { drizzleOAuthRepository } from './modules/mastodon/infrastructure/drizzle-oauth-repository.ts';
import { reportUseCases } from './modules/moderation/application/reports.ts';
import { restrictionUseCases } from './modules/moderation/application/restrictions.ts';
import { drizzleRestrictionRepository } from './modules/moderation/infrastructure/drizzle-restriction-repository.ts';
import { DEFAULTS } from './modules/instance/domain/settings.ts';
import { pruneRemotePosts } from './modules/posts/infrastructure/prune-remote-posts.ts';
import { relayUseCases } from './modules/federation/application/relays.ts';
import { relayRoutes } from './modules/federation/http/relay-routes.ts';
import { drizzleRelayRepository } from './modules/federation/infrastructure/drizzle-relay-repository.ts';
import { InvalidInputError, NotFoundError } from './shared/domain/errors.ts';
import { sanitizeRemoteHtml } from './shared/html/sanitize.ts';
import { toWebp } from './shared/images/webp.ts';

export interface ApiOptions {
  db: Database;
  /** Las pruebas lo sustituyen para no depender de ffmpeg. */
  cleanAudioVideo?: AvCleaner;
  /** Las pruebas lo sustituyen para no salir a la red. */
  fetchLinkCard?: (url: string) => Promise<FetchedCard | null>;
  origin: string;
  kv: KvStore;
  queue: MessageQueue;
  keyEncryptionKey: string;
  /** Dónde se publica el código fuente. */
  sourceUrl?: string | undefined;
  /** Solo pruebas. */
  allowPrivateAddress?: boolean;
  outboxRetryPolicy?: RetryPolicy;
}

const MENTION_TIMEOUT_MS = 5000;

/** Compone los módulos que forman la API y la federación. */
export function createApi(options: ApiOptions) {
  const { db, origin, kv, queue, keyEncryptionKey } = options;
  const postRepository = drizzlePostRepository(db);
  const profilePath = async (): Promise<string | null> => {
    const actor = await identity.profile.find();
    return actor ? `/@${actor.username}` : null;
  };
  // La federación difunde los cambios y a la vez lee de los módulos: se enlaza tarde.
  const identity = createIdentityServices(
    db,
    keyEncryptionKey,
    { profileChanged: () => activityPub.publisher.profileChanged() },
    linkVerifier({
      // La página enlazada debe apuntar al perfil web.
      profileUrls: async (): Promise<string[]> => {
        const path = await profilePath();
        return path ? [new URL(path, origin).href] : [];
      },
      ...(options.allowPrivateAddress && { allowPrivateAddress: true }),
    }),
  );
  const accounts = drizzleRemoteAccountRepository(db);
  const followers = drizzleFollowerRepository(db);
  const following = drizzleFollowingRepository(db);
  const remotePosts = drizzleRemotePostRepository(db);
  const boosts = drizzleBoostRepository(db);
  const reactions = drizzleReactionRepository(db);
  const notifications = drizzleNotificationRepository(db);
  const sender = webPushSender({
    db,
    encryptionKey: keyEncryptionKey,
    origin,
    ...(options.allowPrivateAddress && { allowPrivateAddress: true }),
  });
  const push = pushUseCases({ subscriptions: drizzlePushRepository(db), sender });
  const appPush = appPushUseCases({
    subscriptions: drizzleAppPushRepository(db),
    publicKey: () => sender.publicKey(),
    send: ({ standard, ...subscription }, payload) =>
      sender.send({ ...subscription, legacy: !standard }, payload),
  });
  const moderation = moderationUseCases({
    blocks: drizzleBlockRepository(db),
    accounts,
    followers,
    following,
    notifications,
    ownHost: new URL(origin).hostname,
  });
  const { isBlocked } = moderation;
  const restrictions = restrictionUseCases({
    restrictions: drizzleRestrictionRepository(db),
    moderation,
    accounts,
    following,
  });
  const filters = filterUseCases(drizzleFilterRepository(db));
  const media = drizzleMediaRepository(db);
  const pollVotes = drizzlePollRepository(db);
  const bookmarks = drizzleBookmarkRepository(db);
  const pinRepository = drizzlePinRepository(db);
  const emojis = emojiUseCases({
    emojis: drizzleEmojiRepository(db),
    processImage: async (input) =>
      (
        await toWebp(
          input,
          { width: 128, height: 128, fit: 'inside' },
          // Se cargan allí donde aparecen: mucho más pequeños que una foto.
          { animated: true, maxBytes: MAX_EMOJI_BYTES },
        )
      ).data,
  });
  const cards = linkCardUseCases({
    cards: drizzleLinkCardRepository(db),
    fetch:
      options.fetchLinkCard ??
      linkCardFetcher({
        ...(options.allowPrivateAddress && { allowPrivateAddress: true }),
      }),
  });
  const relayRepository = drizzleRelayRepository(db);
  const posts = postUseCases({
    posts: postRepository,
    media,
    remoteParent,
    quoted: quotedTarget,
    publisher: {
      postUpdated: (post, previous) => activityPub.publisher.postUpdated(post, previous),
      postPublished: (post) => activityPub.publisher.postPublished(post),
      postDeleted: (post) => activityPub.publisher.postDeleted(post),
    },
    mentions: { resolve: resolveMentions },
    maxLength: async () =>
      (await drizzleSettingsRepository(db).find())?.maxPostLength ??
      DEFAULTS.maxPostLength,
  });
  /** Avisa a los navegadores suscritos y a las aplicaciones. */
  async function notifyDevices({ kind, accountId }: NotificationData) {
    const [from] = await accounts.findByIds([accountId]);
    const name = from?.displayName || from?.handle || '';
    const follower = from ? await followers.find(from.actorUri) : null;
    const type =
      kind === 'quote'
        ? 'mention'
        : kind === 'boost'
          ? 'reblog'
          : kind === 'follow' && follower?.state === 'pending'
            ? 'follow_request'
            : kind;
    await Promise.all([
      // Para el móvil, que te citen es una mención.
      push.notify(kind === 'quote' ? 'mention' : kind, name),
      appPush.notify(type, {
        name,
        followed: (await following.find(accountId))?.state === 'accepted',
        follower: follower?.state === 'accepted',
      }),
    ]);
  }
  const ownPostUri = new RegExp(`^${origin}/users/[0-9a-f-]{36}/posts/([0-9a-f-]{36})$`);
  const localId = (uri: string) => ownPostUri.exec(uri)?.[1] ?? null;
  const quoting = quoteUseCases({
    authorizations: drizzleQuoteRepository(db),
    localPosts: postRepository,
    posts: remotePosts,
    accounts,
    followers,
    policy: async () => (await identity.profile.find())?.quotePolicy ?? 'nobody',
    isBlocked,
    localId,
    stampUri: (authorId, id) => `${origin}/users/${authorId}/quotes/${id}`,
    revoked: (...args) => activityPub.quoteRevoked(...args),
    answered: (post) => activityPub.publisher.quoteChanged(post),
  });
  const threads = threadUseCases({
    muted: drizzleMutedThreadRepository(db),
    posts: postRepository,
    remotePosts,
    localUri: (post) => `${origin}/users/${post.authorId}/posts/${post.id}`,
    localId,
  });
  const inbound = inboundUseCases({
    ownQuotes: quoting,
    voted: (postId, actorUri, option) => polls.received(postId, actorUri, option),
    accounts,
    followers,
    following,
    posts: remotePosts,
    localPosts: postRepository,
    boosts,
    // Lo silenciado no genera avisos.
    notifications: {
      ...notifications,
      async add(data) {
        if (await restrictions.mutes(data.accountId)) return false;
        if (await threads.silences([data.postId, data.remotePostId])) return false;
        const added = await notifications.add(data);
        // El aviso al móvil no retrasa ni hace fallar lo que llega.
        if (added) {
          void notifyDevices(data).catch((error: unknown) => {
            getLogger(['neurea', 'push']).error('No se pudo avisar: {error}', {
              error,
            });
          });
        }
        return added;
      },
    },
    isBlocked,
    sanitize: sanitizeRemoteHtml,
    quotes: {
      note: (uri) => activityPub.remoteNotes.fetch(uri),
      stamp: (uri) => activityPub.quoteStamp(uri),
    },
    relayActive: async () =>
      (await relayRepository.list()).some((relay) => relay.state === 'accepted'),
    approvalRequired: async () =>
      (await identity.profile.find())?.manuallyApprovesFollowers ?? false,
  });
  const activityPub = createActivityPub({
    sourceUrl: options.sourceUrl,
    inbound,
    quotes: quoting,
    relays: relayRepository,
    origin,
    kv,
    queue,
    actors: { find: () => identity.profile.find() },
    instance: async () => (await drizzleSettingsRepository(db).find()) ?? DEFAULTS,
    emojis: () => emojis.list(),
    pollResults: async (id, options) =>
      (await pollVotes.results([{ id, options }])).get(id)!,
    posts: {
      findById: (id) => posts.findById(id),
      // Solo se publica en el outbox lo que puede leer cualquiera.
      list: (limit, cursor) => posts.list(limit, cursor, { open: true }),
      count: () => posts.count(),
    },
    pinned: async () => {
      const found = await Promise.all(
        (await pinRepository.list()).map((id) => posts.findById(id)),
      );
      return found.filter((post) => post !== null);
    },
    followers,
    accounts,
    keys: actorKeyStore(db, keyEncryptionKey),
    ...(options.allowPrivateAddress && { allowPrivateAddress: true }),
    ...(options.outboxRetryPolicy && { outboxRetryPolicy: options.outboxRetryPolicy }),
  });
  const polls = pollUseCases({
    posts: remotePosts,
    localPosts: postRepository,
    accounts,
    votes: pollVotes,
    followers,
    publisher: {
      vote: (post, author, options) =>
        activityPub.votePublisher.vote(post, author, options),
    },
    isBlocked,
  });
  const search = searchAccount({
    accounts,
    directory: activityPub.directory,
    isBlocked,
  });

  const relays = relayUseCases({
    relays: relayRepository,
    publisher: activityPub.relayPublisher,
    isBlocked,
    ownOrigin: origin,
    ...(options.allowPrivateAddress && { allowInsecure: true }),
  });

  const lists = listUseCases({ lists: drizzleListRepository(db), following });
  const followedTags = drizzleFollowedTagRepository(db);
  const tags = followedTagUseCases({
    repository: followedTags,
    feed: mastodonTagFeed({
      ...(options.allowPrivateAddress && { allowPrivateAddress: true }),
    }),
    async bring(uri) {
      if (await remotePosts.findByUri(uri)) return false;
      const found = await activityPub.remoteNotes.fetch(uri);
      return (
        found !== null && (await inbound.imported(found.note, found.loadAuthor)) !== null
      );
    },
  });

  const conversations = conversationUseCases({
    posts: postRepository,
    remotePosts,
    remoteNotes: { fetch: (uri) => activityPub.remoteNotes.fetch(uri) },
    imported: (note, loadAuthor) => inbound.imported(note, loadAuthor),
    localUri: (post) => `${origin}/users/${post.authorId}/posts/${post.id}`,
    localId,
    hiddenAccountIds: () => hiddenEverywhere(),
  });

  async function conversation(id: string, options?: { stored: boolean }) {
    const { items, partial } = await conversations.of(id, options);
    const visible = items.filter((item) => !item.hidden);
    const locals = visible.flatMap(({ node }) =>
      node.kind === 'local' ? [node.post] : [],
    );
    const views = await presentLocal(locals);
    const remotes = visible.flatMap(({ node }) =>
      node.kind === 'remote' ? [{ post: node.post, entryId: node.post.id }] : [],
    );
    const present = await presentRemote(remotes);
    return {
      partial,
      items: items.map(({ node, depth, hidden }) => ({
        depth,
        id: node.post.id,
        post: hidden
          ? null
          : node.kind === 'local'
            ? { kind: 'local', ...views[locals.indexOf(node.post)] }
            : present({ post: node.post, entryId: node.post.id }),
      })),
    };
  }

  async function remoteParent(id: string) {
    const post = await remotePosts.findById(id);
    const author = post && (await accounts.findById(post.accountId));
    if (!post || post.deletedAt || !author) {
      throw new InvalidInputError(
        'La publicación a la que respondes no existe.',
        'reply_target_missing',
      );
    }
    if (await isBlocked(author.actorUri)) {
      throw new InvalidInputError('Esa cuenta está bloqueada.', 'account_blocked');
    }
    const { actorUri, handle } = author;
    const parent: RemoteParent = {
      id,
      uri: post.uri,
      url: post.url,
      actorUri,
      handle,
      authorUrl: author.url,
    };
    return { ...parent, visibility: post.visibility };
  }

  /** Lo que se va a citar: propio, o ajeno que cualquiera puede leer. */
  async function quotedTarget(target: QuoteTarget): Promise<PostQuote> {
    const gone = new InvalidInputError(
      'Esa publicación no se puede citar.',
      'cannot_quote',
    );
    if ('local' in target) {
      const post = await posts.findById(target.local);
      if (!post || post.deletedAt || !isOpen(post.visibility)) throw gone;
      return {
        uri: `${origin}/users/${post.authorId}/posts/${post.id}`,
        url: `${origin}/publicaciones/${post.id}`,
        actorUri: null,
        state: 'accepted',
        authorizationUri: null,
      };
    }
    const post = await remotePosts.findById(target.remote);
    const author = post && (await accounts.findById(post.accountId));
    if (!post || post.deletedAt || !author || !isOpen(post.visibility)) throw gone;
    if (await isBlocked(author.actorUri)) {
      throw new InvalidInputError('Esa cuenta está bloqueada.', 'account_blocked');
    }
    return {
      uri: post.uri,
      url: post.url,
      actorUri: author.actorUri,
      state: 'pending',
      authorizationUri: null,
    };
  }

  async function refreshRemote(id: string) {
    const post = await remotePosts.findById(id);
    const author = post && (await accounts.findById(post.accountId));
    if (!post || post.deletedAt || !author) {
      throw new NotFoundError('La publicación no existe.');
    }
    const found = await activityPub.remoteNotes.fetch(post.uri, { fresh: true });
    const note = found?.note;
    if (note?.uri !== post.uri || note.attributedTo !== author.actorUri) {
      throw new InvalidInputError(
        'Su servidor no ha entregado la publicación.',
        'refresh_failed',
      );
    }
    await inbound.noteUpdated(author.actorUri, note);
    const updated = (await remotePosts.findById(id)) ?? post;
    const present = await presentRemote([{ post: updated, entryId: updated.id }]);
    return present({ post: updated, entryId: updated.id });
  }

  /** Publicaciones propias con su autor y lo que han recibido. */
  async function presentLocal(
    items: Post[],
    /** Una cita dentro de otra ya no se incluye. */
    withQuotes = true,
  ) {
    const author = await localAuthor();
    const totals = await notifications.countByPost(items.map((post) => post.id));
    const total = (postId: string, kind: string) =>
      totals.find((t) => t.postId === postId && t.kind === kind)?.total ?? 0;
    const results = await pollVotes.results(
      items.flatMap((post) =>
        post.poll ? [{ id: post.id, options: post.poll.options.length }] : [],
      ),
    );
    const saved = await bookmarks.among(items.map((post) => post.id));
    const pinned = new Set(await pinRepository.list());
    const links = new Map(items.map((post) => [post.id, cardLink(post)]));
    const found = await cards.forUrls([...links.values()].filter((url) => url !== null));
    const images = new Map(
      (await emojis.list()).map((emoji) => [emoji.shortcode, emojiPath(emoji)]),
    );
    const quotes = await Promise.all(
      items.map(async (post) => (withQuotes && post.quote ? ownQuote(post.quote) : null)),
    );
    return items.map((post, i) => ({
      ...presentPost(
        post,
        author,
        {
          favourites: total(post.id, 'favourite'),
          boosts: total(post.id, 'boost'),
        },
        presentCard(found.get(links.get(post.id) ?? '')),
        images,
        saved.has(post.id),
        results.get(post.id),
      ),
      pinned: pinned.has(post.id),
      quote: quotes[i] ?? null,
    }));
  }

  /** Lo que cita una publicación propia. Denegado el permiso, solo el enlace. */
  async function ownQuote({ uri, url, state }: PostQuote) {
    return { state, url, post: state === 'rejected' ? null : await quotedCard(uri) };
  }

  async function quotedCard(uri: string): Promise<object | null> {
    if (localId(uri)) return ownQuoted(uri);
    const target = await remotePosts.findByUri(uri);
    if (!target || target.deletedAt || !isOpen(target.visibility)) return null;
    if ((await hiddenEverywhere()).includes(target.accountId)) return null;
    const present = await presentRemote([{ post: target, entryId: target.id }]);
    const shown = present({ post: target, entryId: target.id });
    return shown.author ? { ...shown, quote: null } : null;
  }

  /** La parte de una conversación que viene de otros servidores. */
  async function remoteThread(post: Post) {
    const hidden = await hiddenEverywhere();
    const parent = post.remoteParent
      ? await remotePosts.findById(post.remoteParent.id)
      : null;
    const replies = await remotePosts.listReplies(post.id, hidden, REPLIES_LIMIT);
    const visible =
      parent && !parent.deletedAt && !hidden.includes(parent.accountId) ? parent : null;
    const present = await presentRemote(
      [...replies, ...(visible ? [visible] : [])].map((p) => ({
        post: p,
        entryId: p.id,
      })),
    );
    return {
      parent: visible
        ? present({ post: visible, entryId: visible.id })
        : post.remoteParent
          ? { deleted: true }
          : null,
      replies: replies.map((reply) => ({
        createdAt: reply.createdAt,
        view: present({ post: reply, entryId: reply.id }),
      })),
    };
  }

  /** Las menciones que no se pueden resolver a tiempo se quedan como texto. */
  async function resolveMentions(content: string): Promise<Mention[]> {
    const found = await Promise.all(
      extractHandles(content).map(async (handle) => {
        const account = await Promise.race([
          accounts.findByHandle(handle).then((known) => known ?? search(`@${handle}`)),
          new Promise<null>((done) => setTimeout(done, MENTION_TIMEOUT_MS, null).unref()),
        ]).catch(() => null);
        if (!account || (await isBlocked(account.actorUri))) return null;
        return { handle, actorUri: account.actorUri, url: account.url };
      }),
    );
    return found.filter((mention) => mention !== null);
  }

  const guard = sessionGuard(identity.sessions, origin.startsWith('https://'));

  const relationships = followingUseCases({
    accounts,
    following,
    publisher: activityPub.followPublisher,
    isBlocked,
  });
  const followerActions = followerUseCases({
    accounts,
    followers,
    publisher: activityPub.followerPublisher,
  });
  const reacting = reactionUseCases({
    posts: remotePosts,
    accounts,
    reactions,
    publisher: activityPub.reactionPublisher,
    isBlocked,
  });
  const bookmarking = bookmarkUseCases({
    bookmarks,
    async exists({ kind, id }) {
      const post = await (kind === 'local' ? posts : remotePosts).findById(id);
      return Boolean(post && !post.deletedAt);
    },
  });
  const pins = pinUseCases({
    pins: pinRepository,
    find: (id) => posts.findById(id),
    publisher: {
      postPinned: (post) => activityPub.publisher.postPinned(post),
      postUnpinned: (post) => activityPub.publisher.postUnpinned(post),
    },
  });
  const presentRemote = remotePresenter({
    origin,
    filters: () => filters.list(),
    bookmarks,
    cards,
    accounts,
    reactions,
    posts: remotePosts,
    hiddenAccountIds: () => hiddenEverywhere(),
    ownQuoted,
    measures: () => restrictions.lookup(),
  });

  /** Una publicación nuestra, para enseñarla dentro de la que la cita. */
  async function ownQuoted(uri: string): Promise<OwnQuoted | null> {
    const id = localId(uri);
    const post = id ? await posts.findById(id) : null;
    if (!post || post.deletedAt || !isOpen(post.visibility)) return null;
    const [shown] = await presentLocal([post], false);
    if (!shown?.author) return null;
    const { username, displayName, avatarUrl } = shown.author;
    return {
      postId: post.id,
      own: true,
      contentHtml: shown.contentHtml,
      emojis: [],
      contentWarning: shown.contentWarning,
      url: new URL(`/publicaciones/${post.id}`, origin).href,
      hasAttachments: false,
      attachments: shown.attachments,
      sensitive: shown.sensitive,
      createdAt: shown.createdAt,
      author: {
        id: '',
        handle: `${username}@${new URL(origin).host}`,
        displayName: displayName || username,
        avatarUrl,
        emojis: [],
      },
    };
  }

  /** Bloqueadas y cuentas silenciadas. */
  async function hiddenEverywhere() {
    const { everywhere } = await restrictions.silencedIds();
    return [...(await moderation.blockedAccountIds()), ...everywhere];
  }

  /** Además, las de dominios silenciados. */
  async function hiddenPublicly() {
    const { publicly } = await restrictions.silencedIds();
    return [...(await moderation.blockedAccountIds()), ...publicly];
  }

  async function localAuthor() {
    const profile = await identity.profile.getPublic();
    if (!profile) return null;
    const { username, displayName, avatarUrl } = profile;
    return { username, displayName, avatarUrl };
  }

  type After = Parameters<typeof remotePosts.list>[2];

  async function toEntries(
    refs: (Parameters<Awaited<ReturnType<typeof presentRemote>>>[0] & {
      createdAt: Date;
    })[],
  ): Promise<TimelineEntry[]> {
    const present = await presentRemote(refs);
    return refs.map((ref) => ({
      id: ref.entryId,
      createdAt: ref.createdAt,
      present: () => present(ref),
    }));
  }

  /** Publicaciones de cuentas remotas como fuente del timeline. */
  const postSource =
    (accountIds: string[], followed?: Parameters<typeof remotePosts.list>[3]) =>
    async (limit: number, after: After) =>
      toEntries(
        (await remotePosts.list(accountIds, limit, after, followed)).map((post) => ({
          post,
          entryId: post.id,
          createdAt: post.createdAt,
        })),
      );

  /** Los marcadores, en el orden en que se guardaron. */
  async function bookmarkedPosts() {
    const hidden = await moderation.blockedAccountIds();
    return mergedTimeline<TimelineEntry>([
      async (limit, after) => {
        const saved = await bookmarks.list(limit, after, hidden);
        const ids = (kind: 'local' | 'remote') =>
          saved.flatMap(({ target }) => (target.kind === kind ? [target.id] : []));
        const own = await Promise.all(ids('local').map((id) => posts.findById(id)));
        const views = await presentLocal(own.filter((post) => post !== null));
        const remote = (await remotePosts.findByIds(ids('remote'))).map((post) => ({
          post,
          entryId: post.id,
        }));
        const present = await presentRemote(remote);
        const shown = new Map<string, object>([
          ...views.map((view) => [view.id, { kind: 'local', ...view }] as const),
          ...remote.map((ref) => [ref.entryId, present(ref)] as const),
        ]);
        return saved.map(({ id, createdAt, target }) => ({
          id,
          createdAt,
          present: () => shown.get(target.id)!,
        }));
      },
    ]);
  }

  /** Lo marcado como favorito, en el orden en que se marcó. */
  async function favouritePosts() {
    const hidden = await moderation.blockedAccountIds();
    return mergedTimeline<TimelineEntry>([
      async (limit, after) => {
        const liked = await reactions.likes(limit, after, hidden);
        const found = await remotePosts.findByIds(liked.map((like) => like.postId));
        const present = await presentRemote(
          found.map((post) => ({ post, entryId: post.id })),
        );
        const shown = new Map(
          found.map((post) => [post.id, present({ post, entryId: post.id })]),
        );
        return liked.map(({ postId, createdAt }) => ({
          id: postId,
          createdAt,
          present: () => shown.get(postId)!,
        }));
      },
    ]);
  }

  /** Publicaciones propias y remotas que contienen un texto. */
  async function searchPosts(text: string) {
    const hidden = await hiddenPublicly();
    return mergedTimeline<TimelineEntry>([
      localSource({ text }),
      async (limit, after) =>
        toEntries(
          (await remotePosts.search(text, hidden, limit, after)).map((post) => ({
            post,
            entryId: post.id,
            createdAt: post.createdAt,
          })),
        ),
    ]);
  }

  const localSource =
    (filter: Parameters<typeof posts.listAfter>[2] = {}) =>
    async (limit: number, after: After): Promise<TimelineEntry[]> => {
      const rows = await posts.listAfter(limit, after, filter);
      const views = await presentLocal(rows);
      return rows.map((post, i) => ({
        id: post.id,
        createdAt: post.createdAt,
        present: () => ({ kind: 'local', ...views[i] }),
      }));
    };

  async function listTimeline(memberIds: string[]) {
    const hidden = await hiddenEverywhere();
    const followed = new Set(
      (await following.list())
        .filter((entry) => entry.state === 'accepted')
        .map((entry) => entry.accountId),
    );
    const members = memberIds.filter((id) => followed.has(id) && !hidden.includes(id));
    return mergedTimeline<TimelineEntry>([
      postSource(members),
      boostSource(members, hidden),
    ]);
  }

  const boostSource =
    (accountIds: string[], excluded: string[]) => async (limit: number, after: After) =>
      toEntries(
        (await boosts.list(accountIds, excluded, limit, after)).map((boost) => ({
          post: boost.post,
          entryId: boost.id,
          createdAt: boost.createdAt,
          boostedById: boost.accountId,
        })),
      );

  /** Los avisos, con la cuenta y la publicación de cada uno. */
  async function presentNotifications(items: Notification[]) {
    const remote = await remotePosts.findByIds(
      items.flatMap((item) => item.remotePostId ?? []),
    );
    const present = await presentRemote(
      remote.map((post) => ({ post, entryId: post.id })),
    );
    const who = new Map(
      (await accounts.findByIds(items.map((item) => item.accountId))).map((a) => [
        a.id,
        presentAccount(a),
      ]),
    );
    const own = await Promise.all(
      items.flatMap((item) => (item.postId ? posts.findById(item.postId) : [])),
    );
    const local = await presentLocal(
      own.filter((p) => p !== null && !p.deletedAt) as Post[],
    );
    return Promise.all(
      items.map(async (item) => {
        const mention = remote.find((post) => post.id === item.remotePostId);
        const mine = local.find((post) => post.id === item.postId);
        return {
          id: item.id,
          kind: item.kind,
          createdAt: item.createdAt.toISOString(),
          read: item.readAt !== null,
          account: who.get(item.accountId),
          post:
            mention && !mention.deletedAt
              ? present({ post: mention, entryId: mention.id })
              : mine
                ? { kind: 'local', ...mine }
                : null,
        };
      }),
    );
  }

  /** Mensajes directos, enviados y recibidos, por fecha. */
  async function messages() {
    const hidden = await hiddenEverywhere();
    return mergedTimeline<TimelineEntry>([
      localSource({ direct: true }),
      async (limit, after) =>
        toEntries(
          (await remotePosts.listDirect(limit, after))
            .filter((post) => !hidden.includes(post.accountId))
            .map((post) => ({ post, entryId: post.id, createdAt: post.createdAt })),
        ),
    ]);
  }

  /** Los bots que no se siguen, si se ha pedido no verlos. */
  async function unwantedBots() {
    if (!(await drizzleSettingsRepository(db).find())?.hideBots) return [];
    const followed = new Set((await following.list()).map((f) => f.accountId));
    return (await accounts.listBotIds()).filter((id) => !followed.has(id));
  }

  async function federatedTimeline() {
    const hidden = [...(await hiddenPublicly()), ...(await unwantedBots())];
    return mergedTimeline<TimelineEntry>([
      localSource({ publicOnly: true }),
      async (limit, after) =>
        toEntries(
          (await remotePosts.listPublic(hidden, limit, after)).map((post) => ({
            post,
            entryId: post.id,
            createdAt: post.createdAt,
          })),
        ),
    ]);
  }

  async function homeTimeline() {
    const hidden = await hiddenEverywhere();
    const accepted = (await following.list())
      .filter((entry) => entry.state === 'accepted')
      .map((entry) => entry.accountId)
      .filter((id) => !hidden.includes(id));
    return mergedTimeline<TimelineEntry>([
      localSource(),
      postSource(accepted, {
        tags: await followedTags.tags(),
        // Por etiqueta llegan desconocidos: ahí cuenta también el dominio silenciado.
        excludedAccountIds: await hiddenPublicly(),
      }),
      boostSource(accepted, hidden),
    ]);
  }

  const oauth = oauthUseCases({ repository: drizzleOAuthRepository(db) });
  const settings = async () =>
    (await drizzleSettingsRepository(db).find()) ?? { ...DEFAULTS, logo: null };
  const uploads = mediaUseCases({
    media,
    process: (input) => toWebp(input, { width: 1920, height: 1920, fit: 'inside' }),
    clean: options.cleanAudioVideo ?? cleanWithFfmpeg,
  });
  const clientSource = mastodonSource({
    origin,
    settings,
    profile: () => identity.profile.find(),
    accounts,
    posts,
    remotePosts,
    followers,
    following,
    notifications,
    isBlocked,
    mutes: (id) => restrictions.mutes(id),
    pinned: () => pins.list(),
    rejectsMedia: async (uri) => (await restrictions.lookup())(uri).rejectMedia,
    hiddenAccountIds: hiddenEverywhere,
    emojis: () => emojis.list(),
    lists: () => lists.all(),
    presentLocal,
    presentRemote,
    conversation,
    timelines: {
      home: homeTimeline,
      local: async () => mergedTimeline([localSource({ publicOnly: true })]),
      federated: federatedTimeline,
      messages,
      async tag(tag) {
        const excludedAccountIds = await hiddenPublicly();
        return mergedTimeline([
          localSource({ publicOnly: true, tag }),
          postSource([], { tags: [tag], excludedAccountIds }),
        ]);
      },
      list: async (id) => listTimeline((await lists.get(id)).memberIds),
      async accountTimeline(id) {
        if ((await identity.profile.find())?.id === id) {
          return mergedTimeline([localSource()]);
        }
        if (!(await accounts.findById(id))) return null;
        const hidden = (await moderation.blockedAccountIds()).includes(id);
        return mergedTimeline([postSource(hidden ? [] : [id])]);
      },
    },
  });

  /** OAuth y la API de Mastodon, fuera de `/api` de nuestra web. */
  const clientRoutes: FastifyPluginAsync = async (app) => {
    await app.register(
      oauthPublicRoutes({ oauth, origin, vapidKey: () => sender.publicKey() }),
    );
    await app.register(
      mastodonClientRoutes({
        oauth,
        source: clientSource,
        push: appPush,
        actions: {
          posts,
          remotePosts,
          media,
          upload: (accountId, data) => uploads.upload(accountId, data),
          prepare: (post) => cards.prepare(cardLink(post)),
          react: (id, kind, active) => reacting.set(id, kind, active),
          follow: (id) => relationships.follow(id),
          unfollow: (id) => relationships.unfollow(id),
          notifications,
          markers: drizzleMarkerRepository(db),
          approveFollower: (id) => followerActions.approve(id),
          removeFollower: (id) => followerActions.remove(id),
          bookmark: (target, active) => bookmarking.set(target, active),
          bookmarked: bookmarkedPosts,
          favourites: favouritePosts,
          pin: (accountId, id, pinned) => pins.set(accountId, id, pinned),
          searchPosts,
          async resolveAccount(query) {
            // Una búsqueda que no es una dirección, o que no responde, no es un error.
            const handle = /^[^@/\s]+@[^@/\s]+$/.test(query) ? `@${query}` : query;
            return search(handle).then(
              (account) => account.id,
              () => null,
            );
          },
          vote: (postId, choices) => polls.vote(postId, choices),
          filters,
          lists,
        },
        origin,
        version: SOFTWARE_VERSION,
      }),
    );
  };

  const routes: FastifyPluginAsync = async (api) => {
    await api.register(cookiePlugin);
    api.decorateRequest('accountId', '');
    const instance = instanceUseCases({
      settings: drizzleSettingsRepository(db),
      processLogo: async (input) =>
        (await toWebp(input, { width: 512, height: 512, fit: 'inside' })).data,
    });
    await api.register(
      instanceRoutes({
        ...instance,
        renderIcon,
        iconBackground: ICON_BACKGROUND,
        requireSession: guard.requireSession,
        sourceUrl: options.sourceUrl ?? null,
        handle: async () => {
          const owner = await identity.profile.getPublic();
          return owner && `@${owner.username}@${new URL(origin).host}`;
        },
      }),
    );
    await api.register(
      aboutRoutes({
        ...instance,
        requireSession: guard.requireSession,
        version: SOFTWARE_VERSION,
        sourceUrl: options.sourceUrl ?? null,
        async contact() {
          const owner = await identity.profile.getPublic();
          if (!owner) return null;
          const { username, displayName, avatarUrl } = owner;
          const handle = `@${username}@${new URL(origin).host}`;
          return { username, displayName, avatarUrl, handle };
        },
        // Solo dominios: lo puesto a cuentas concretas no se publica.
        servers: async () =>
          (await restrictions.overview()).items
            .filter((item) => item.kind === 'domain')
            .map(({ label, blocked, silenced, sensitive, rejectMedia, reason }) => ({
              domain: label,
              blocked,
              silenced,
              sensitive,
              rejectMedia,
              reason,
            })),
        html: async (markdown) =>
          pageHtml(markdown, {
            emojis: new Map(
              (await emojis.list()).map((e) => [e.shortcode, emojiPath(e)]),
            ),
          }),
      }),
    );
    await api.register(identityRoutes({ ...identity, guard }));
    await api.register(
      oauthSessionRoutes({ oauth, requireSession: guard.requireSession }),
    );
    await api.register(
      postRoutes({
        posts,
        requireSession: guard.requireSession,
        present: presentLocal,
        remoteThread,
        prepare: (post) => cards.prepare(cardLink(post)),
      }),
    );
    await api.register(
      pinRoutes({ ...pins, present: presentLocal, requireSession: guard.requireSession }),
    );
    await api.register(emojiRoutes({ emojis, requireSession: guard.requireSession }));
    await api.register(linkCardRoutes({ cards, requireSession: guard.requireSession }));
    await api.register(mediaRoutes({ ...uploads, requireSession: guard.requireSession }));
    await api.register(
      relationshipRoutes({
        ...relationships,
        approveFollower: (id) => followerActions.approve(id),
        removeFollower: (id) => followerActions.remove(id),
        search,
        accounts,
        following,
        followers,
        isBlocked,
        rejectsMedia: async (uri) => (await restrictions.lookup())(uri).rejectMedia,
        requireSession: guard.requireSession,
      }),
    );
    await api.register(
      timelineRoutes({
        federated: federatedTimeline,
        home: homeTimeline,
        messages,
        bookmarks: bookmarkedPosts,
        favourites: favouritePosts,
        account: async (id) => {
          const hidden = (await moderation.blockedAccountIds()).includes(id);
          return mergedTimeline([postSource(hidden ? [] : [id])]);
        },
        requireSession: guard.requireSession,
      }),
    );
    await api.register(
      discoveryRoutes({
        search: searchPosts,
        listTimeline,
        conversation,
        lists,
        members: async (ids) => (await accounts.findByIds(ids)).map(presentAccount),
        tags,
        requireSession: guard.requireSession,
      }),
    );
    await api.register(
      reactionRoutes({ ...reacting, requireSession: guard.requireSession }),
    );
    await api.register(
      bookmarkRoutes({ ...bookmarking, requireSession: guard.requireSession }),
    );
    await api.register(pollRoutes({ ...polls, requireSession: guard.requireSession }));
    await api.register(
      refreshRoutes({ refresh: refreshRemote, requireSession: guard.requireSession }),
    );
    await api.register(
      quoteRoutes({
        revoke: (id) => quoting.revoke(id),
        requireSession: guard.requireSession,
      }),
    );
    await api.register(pushRoutes({ ...push, requireSession: guard.requireSession }));
    await api.register(
      notificationRoutes({
        notifications,
        present: presentNotifications,
        requireSession: guard.requireSession,
      }),
    );
    await api.register(
      moderationRoutes({
        ...moderation,
        restrictions,
        reports: reportUseCases({ accounts, publisher: activityPub.reportPublisher }),
        requireSession: guard.requireSession,
      }),
    );
    await api.register(
      filterRoutes({ ...filters, requireSession: guard.requireSession }),
    );
    await api.register(
      threadRoutes({ ...threads, requireSession: guard.requireSession }),
    );
    await api.register(relayRoutes({ ...relays, requireSession: guard.requireSession }));
  };

  const keys = actorKeyStore(db, keyEncryptionKey);

  return {
    identity,
    async verifyKeys(): Promise<void> {
      const actor = await identity.profile.find();
      if (actor) await keys.getKeyPairs(actor.id);
    },
    routes,
    clientRoutes,
    /** Envía los resultados de las encuestas propias que han cambiado. */
    async publishPollResults(now = new Date()): Promise<number> {
      const ids = await pollVotes.pending(now);
      for (const id of ids) {
        const post = await posts.findById(id);
        if (!post) continue;
        await activityPub.publisher.pollUpdated(post, await pollVotes.voters(id));
        await pollVotes.sent(id, now);
      }
      return ids.length;
    },
    /** Trae lo nuevo de las etiquetas seguidas. */
    refreshFollowedTags: () => tags.refresh(),
    /** Borra lo remoto que ha superado el plazo. Devuelve cuántas publicaciones. */
    async pruneRemotePosts(now = new Date()): Promise<number> {
      const settings = await drizzleSettingsRepository(db).find();
      const days = settings?.retentionDays ?? DEFAULTS.retentionDays;
      if (!days) return 0;
      return pruneRemotePosts(db, new Date(now.getTime() - days * 86_400_000));
    },
    federation: activityPub.federation,
    federationRoutes: federationPlugin(
      activityPub.federation,
      origin,
      isBlocked,
      profilePath,
    ),
  };
}
