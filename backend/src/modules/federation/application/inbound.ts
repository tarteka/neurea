/** Reglas sobre lo que llega de otros servidores, ya traducido desde ActivityStreams. */
import { withRemoteEmojis } from '../../../shared/html/emojis.ts';
import type {
  RemoteAccount,
  RemoteAccountData,
  RemoteAccountRepository,
} from '../../accounts/domain/remote-account.ts';
import type { IsBlocked } from '../../moderation/domain/block.ts';
import type { NotificationRepository } from '../../notifications/domain/notification.ts';
import type { RemotePoll } from '../../posts/domain/poll.ts';
import type { PostRepository } from '../../posts/domain/post.ts';
import type { QuoteUseCases } from '../../posts/application/quotes.ts';
import type {
  BoostRepository,
  RemoteAttachment,
  RemotePost,
  RemotePostData,
  RemotePostRepository,
  RemoteQuote,
} from '../../posts/domain/remote-post.ts';
import type { Mention } from '../../posts/domain/mention.ts';
import { isOpen, type Visibility } from '../../posts/domain/visibility.ts';
import type { FollowerRepository } from '../../relationships/domain/follower.ts';
import type { FollowingRepository } from '../../relationships/domain/following.ts';

export interface IncomingNote {
  uri: string;
  /** La marca su autor. */
  sensitive: boolean;
  attributedTo: string | null;
  contentHtml: string;
  contentWarning: string | null;
  url: string | null;
  published: Date | null;
  visibility: Visibility;
  /** Figuramos como destinatarios. */
  addressedToUs: boolean;
  hasAttachments: boolean;
  attachments: RemoteAttachment[];
  replyToPostId: string | null;
  inReplyToUri: string | null;
  tags: string[];
  /** Emoticonos propios de su servidor. */
  emojis?: { shortcode: string; url: string }[];
  /** A quién menciona. */
  mentions?: Mention[];
  /** Nos menciona o responde a una publicación nuestra. */
  mentionsUs: boolean;
  poll: RemotePoll | null;
  /** Si es un voto a una encuesta nuestra, la opción elegida. */
  voteFor: string | null;
  quote?:
    | {
        uri: string;
        authorizationUri: string | null;
        /** Formato antiguo, que no lleva permisos. */
        legacy: boolean;
      }
    | null
    | undefined;
}

/** El permiso para citar, tal como lo publica el autor citado (FEP-044f). */
export interface QuoteStamp {
  id: string;
  attributedTo: string | null;
  interactingObject: string | null;
  interactionTarget: string | null;
}

/** Lo que hay que pedir a otros servidores para enseñar una cita. */
export interface QuoteSource {
  note(uri: string): Promise<{ note: IncomingNote; loadAuthor: AccountLoader } | null>;
  stamp(uri: string): Promise<QuoteStamp | null>;
}

/** Una cita dentro de una cita se comprueba; más adentro, no. */
const MAX_QUOTE_DEPTH = 2;

/** Carga los datos de una cuenta solo cuando hacen falta. */
export type AccountLoader = () => Promise<RemoteAccountData | null>;

export const MAX_REMOTE_CONTENT = 100_000;

const sameOrigin = (a: string, b: string) =>
  URL.canParse(a) && URL.canParse(b) && new URL(a).origin === new URL(b).origin;

export function inboundUseCases(deps: {
  accounts: RemoteAccountRepository;
  followers: FollowerRepository;
  following: FollowingRepository;
  posts: RemotePostRepository;
  localPosts: Pick<PostRepository, 'findById'>;
  boosts: BoostRepository;
  notifications: NotificationRepository;
  isBlocked: IsBlocked;
  quotes?: QuoteSource;
  /** Las citas a publicaciones nuestras. */
  ownQuotes?: Pick<QuoteUseCases, 'localId' | 'approves'>;
  sanitize: (html: string) => string;
  now?: () => Date;
  /** Un voto a una encuesta propia. */
  voted: (postId: string, actorUri: string, option: string) => Promise<void>;
  /** ¿Hay que aprobar a mano los seguidores nuevos? */
  approvalRequired: () => Promise<boolean>;
  /** ¿Estamos suscritos a algún relay? */
  relayActive: () => Promise<boolean>;
}) {
  const { accounts, followers, following, posts, boosts, notifications } = deps;
  const { isBlocked, sanitize, now = () => new Date() } = deps;

  const isFollowed = async (account: RemoteAccount) =>
    (await following.find(account.id)) !== null;

  async function known(actorUri: string, load: AccountLoader) {
    const existing = await accounts.findByActorUri(actorUri);
    if (existing) return existing;
    const data = await load();
    return data?.actorUri === actorUri ? accounts.upsert(data) : null;
  }

  /** Publicaciones propias de quien las firma. */
  function acceptable(actorUri: string, note: IncomingNote): boolean {
    return (
      note.attributedTo === actorUri &&
      sameOrigin(note.uri, actorUri) &&
      note.contentHtml.length <= MAX_REMOTE_CONTENT
    );
  }

  /** Trae lo citado y comprueba que su autor lo permite. */
  async function resolveQuote(note: IncomingNote, depth: number): Promise<RemoteQuote> {
    const { quote } = note;
    if (!quote || quote.uri === note.uri || !/^https?:\/\//i.test(quote.uri)) {
      return { quoteUri: null, quoteAuthorizationUri: null, quoteApproved: false };
    }
    const found = {
      quoteUri: quote.uri,
      quoteAuthorizationUri: quote.authorizationUri,
      quoteApproved: false,
    };
    if (depth >= MAX_QUOTE_DEPTH || (await isBlocked(quote.uri))) return found;
    const own = deps.ownQuotes?.localId(quote.uri);
    if (own) {
      const quoteApproved = await deps.ownQuotes!.approves({
        actorUri: note.attributedTo!,
        postId: own,
        quotingUri: note.uri,
        authorizationUri: quote.authorizationUri,
        legacy: quote.legacy,
      });
      return { ...found, quoteApproved };
    }
    let target = await posts.findByUri(quote.uri);
    if (!target) {
      const remote = await deps.quotes?.note(quote.uri);
      if (remote?.note.uri === quote.uri) {
        target = await importNote(remote.note, remote.loadAuthor, depth + 1);
      }
    }
    if (!target || target.deletedAt || !isOpen(target.visibility)) return found;
    const author = (await accounts.findByIds([target.accountId]))[0];
    if (!author) return found;
    // Citarse a uno mismo no necesita permiso.
    if (author.actorUri === note.attributedTo) return { ...found, quoteApproved: true };
    if (!quote.authorizationUri) return { ...found, quoteApproved: quote.legacy };
    const stamp = sameOrigin(quote.authorizationUri, author.actorUri)
      ? await deps.quotes?.stamp(quote.authorizationUri)
      : null;
    return {
      ...found,
      quoteApproved:
        stamp?.id === quote.authorizationUri &&
        stamp.attributedTo === author.actorUri &&
        stamp.interactingObject === note.uri &&
        stamp.interactionTarget === target.uri,
    };
  }

  async function toPost(
    accountId: string,
    note: IncomingNote,
    depth = 0,
  ): Promise<RemotePostData> {
    const published = note.published ?? now();
    return {
      accountId,
      uri: note.uri,
      contentHtml: withRemoteEmojis(sanitize(note.contentHtml), note.emojis ?? []),
      contentWarning: note.contentWarning,
      emojis: note.emojis ?? [],
      url: note.url && /^https?:\/\//i.test(note.url) ? note.url : note.uri,
      hasAttachments: note.hasAttachments,
      sensitive: note.sensitive,
      attachments: note.attachments,
      replyToPostId: note.replyToPostId,
      inReplyToUri: note.inReplyToUri,
      tags: note.tags,
      mentions: note.mentions ?? [],
      visibility: note.visibility,
      // Una fecha futura fijaría la publicación arriba del timeline.
      createdAt: new Date(Math.min(published.getTime(), now().getTime())),
      poll: note.poll,
      ...(await resolveQuote(note, depth)),
    };
  }

  async function store(
    accountId: string,
    note: IncomingNote,
    depth = 0,
  ): Promise<RemotePost | null> {
    const data = await toPost(accountId, note, depth);
    // Una respuesta a algo que no existe se guarda sin enlazar.
    const parent = data.replyToPostId && (await ownPost(data.replyToPostId));
    await posts.insert({ ...data, replyToPostId: parent ? parent.id : null });
    const post = await posts.findByUri(note.uri);
    return post && !post.deletedAt && post.accountId === accountId ? post : null;
  }

  /** Publicación propia y visible, o null. */
  async function ownPost(id: string) {
    const post = await deps.localPosts.findById(id);
    return post && !post.deletedAt ? post : null;
  }

  /**
   * Guarda una publicación que hemos ido a buscar nosotros. Solo lo que puede leer
   * cualquiera, y nunca de quien está bloqueado.
   */
  async function importNote(
    note: IncomingNote,
    loadAuthor: AccountLoader,
    depth: number,
  ): Promise<RemotePost | null> {
    const author = note.attributedTo;
    if (!author || (await isBlocked(author)) || !acceptable(author, note)) return null;
    if (!isOpen(note.visibility)) return null;
    const account = await known(author, loadAuthor);
    return account ? store(account.id, note, depth) : null;
  }

  return {
    isBlocked,

    has: async (uri: string) => (await posts.findByUri(uri)) !== null,

    /** True si hay que responder ya con un `Accept`. */
    async followReceived(
      data: RemoteAccountData,
      followUri: string | null,
    ): Promise<boolean> {
      const { actorUri, inboxUri, sharedInboxUri } = data;
      if (await isBlocked(actorUri)) return false;
      const account = await accounts.upsert(data);
      const current = await followers.find(actorUri);
      const accepted = current?.state === 'accepted' || !(await deps.approvalRequired());
      await followers.save({
        actorUri,
        inboxUri,
        sharedInboxUri,
        followUri,
        state: accepted ? 'accepted' : 'pending',
      });
      await notifications.add({
        kind: 'follow',
        accountId: account.id,
        postId: null,
        remotePostId: null,
      });
      return accepted;
    },
    async followUndone(actorUri: string): Promise<void> {
      await followers.remove(actorUri);
      const account = await accounts.findByActorUri(actorUri);
      if (account) {
        await notifications.remove({
          kind: 'follow',
          accountId: account.id,
          postId: null,
        });
      }
    },

    async followAnswered(actorUri: string, followUri: string, accepted: boolean) {
      const account = await accounts.findByActorUri(actorUri);
      if (!account) return;
      if (accepted) await following.accept(account.id, followUri);
      else if ((await following.find(account.id))?.followUri === followUri) {
        await following.remove(account.id);
      }
    },

    async noteCreated(
      actorUri: string,
      note: IncomingNote,
      load: AccountLoader,
    ): Promise<void> {
      if ((await isBlocked(actorUri)) || !acceptable(actorUri, note)) return;
      // Un voto no es una respuesta: no se guarda ni avisa.
      if (note.voteFor !== null && note.replyToPostId) {
        const parent = await ownPost(note.replyToPostId);
        if (parent?.poll) {
          await deps.voted(parent.id, actorUri, note.voteFor);
          return;
        }
      }
      const existing = await accounts.findByActorUri(actorUri);
      const followed = existing !== null && (await isFollowed(existing));
      // Un mensaje directo tiene que ir a nosotros.
      if (note.visibility === 'direct' && !note.addressedToUs) return;
      const quotedId = note.quote ? deps.ownQuotes?.localId(note.quote.uri) : null;
      // De quien no seguimos solo interesa lo dirigido a nosotros, lo que nos cita y,
      // si hay un relay, lo público.
      const wanted = followed || note.mentionsUs || Boolean(quotedId);
      if (!wanted && !(note.visibility === 'public' && (await deps.relayActive()))) {
        return;
      }
      const account = existing ?? (await known(actorUri, load));
      if (!account) return;
      const post = await store(account.id, note);
      // Una cita que enseñamos avisa como tal, aunque además nos mencione.
      if (post?.quoteApproved && quotedId) {
        await notifications.add({
          kind: 'quote',
          accountId: account.id,
          postId: quotedId,
          remotePostId: post.id,
        });
      } else if (post && note.mentionsUs) {
        await notifications.add({
          kind: 'mention',
          accountId: account.id,
          postId: null,
          remotePostId: post.id,
        });
      }
    },
    /** Solo cambia lo que ya teníamos. */
    async noteUpdated(actorUri: string, note: IncomingNote): Promise<void> {
      if ((await isBlocked(actorUri)) || !acceptable(actorUri, note)) return;
      const account = await accounts.findByActorUri(actorUri);
      // Solo cambia lo que ya teníamos: de lo demás no se trae ni la cita.
      if (account && (await posts.findByUri(note.uri))) {
        await posts.update(await toPost(account.id, note));
      }
    },
    /** El autor citado retira su permiso. */
    async quoteRevoked(actorUri: string, stampUri: string): Promise<void> {
      if (!sameOrigin(stampUri, actorUri)) return;
      for (const post of await posts.listByQuoteAuthorization(stampUri)) {
        const target = post.quoteUri && (await posts.findByUri(post.quoteUri));
        if (!target) continue;
        const [author] = await accounts.findByIds([target.accountId]);
        if (author?.actorUri === actorUri) await posts.revokeQuote(post.id);
      }
    },
    async noteDeleted(actorUri: string, uri: string): Promise<void> {
      if (!sameOrigin(uri, actorUri)) return;
      const account = await accounts.findByActorUri(actorUri);
      if (!account) return;
      // De quien seguimos se deja lápida aunque no haya llegado todavía.
      if ((await isFollowed(account)) || (await posts.findByUri(uri))) {
        await posts.markDeleted(uri, account.id);
      }
    },

    async liked(actorUri: string, postId: string, load: AccountLoader) {
      if ((await isBlocked(actorUri)) || !(await ownPost(postId))) return;
      const account = await known(actorUri, load);
      if (!account) return;
      await notifications.add({
        kind: 'favourite',
        accountId: account.id,
        postId,
        remotePostId: null,
      });
    },
    async ownPostBoosted(actorUri: string, postId: string, load: AccountLoader) {
      if ((await isBlocked(actorUri)) || !(await ownPost(postId))) return;
      const account = await known(actorUri, load);
      if (!account) return;
      await notifications.add({
        kind: 'boost',
        accountId: account.id,
        postId,
        remotePostId: null,
      });
    },
    /** Antes de descargar lo republicado: ¿nos interesa quien lo republica? */
    async wantsBoostFrom(actorUri: string): Promise<boolean> {
      if (await isBlocked(actorUri)) return false;
      const account = await accounts.findByActorUri(actorUri);
      return account !== null && (await isFollowed(account));
    },
    async boosted(
      actorUri: string,
      activity: { uri: string; published: Date | null },
      note: IncomingNote,
      loadAuthor: AccountLoader,
    ): Promise<void> {
      const author = note.attributedTo;
      if (!author || (await isBlocked(author)) || !acceptable(author, note)) return;
      if (!isOpen(note.visibility)) return;
      const booster = await accounts.findByActorUri(actorUri);
      if (!booster || !sameOrigin(activity.uri, actorUri)) return;
      const account = await known(author, loadAuthor);
      const post = account && (await store(account.id, note));
      if (!post) return;
      const at = activity.published ?? now();
      await boosts.add({
        accountId: booster.id,
        postId: post.id,
        activityUri: activity.uri,
        createdAt: new Date(Math.min(at.getTime(), now().getTime())),
      });
    },
    /** Para conversaciones y etiquetas seguidas. */
    imported: (note: IncomingNote, loadAuthor: AccountLoader) =>
      importNote(note, loadAuthor, 0),

    async likeUndone(actorUri: string, postId: string): Promise<void> {
      const account = await accounts.findByActorUri(actorUri);
      if (account) {
        await notifications.remove({ kind: 'favourite', accountId: account.id, postId });
      }
    },
    async boostUndone(actorUri: string, activityUri: string, postId: string | null) {
      const account = await accounts.findByActorUri(actorUri);
      if (!account) return;
      await boosts.remove(account.id, activityUri);
      if (postId) {
        await notifications.remove({ kind: 'boost', accountId: account.id, postId });
      }
    },

    /** Actualiza solo lo que ya conocíamos. */
    async accountUpdated(data: RemoteAccountData): Promise<void> {
      if (await isBlocked(data.actorUri)) return;
      if (await accounts.findByActorUri(data.actorUri)) await accounts.upsert(data);
    },
    async accountDeleted(actorUri: string): Promise<void> {
      await followers.remove(actorUri);
      await accounts.remove(actorUri);
    },
  };
}

export type InboundUseCases = ReturnType<typeof inboundUseCases>;
