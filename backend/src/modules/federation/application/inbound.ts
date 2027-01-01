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
import type {
  BoostRepository,
  RemoteAttachment,
  RemotePost,
  RemotePostData,
  RemotePostRepository,
} from '../../posts/domain/remote-post.ts';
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
  /** Nos menciona o responde a una publicación nuestra. */
  mentionsUs: boolean;
  poll: RemotePoll | null;
  /** Si es un voto a una encuesta nuestra, la opción elegida. */
  voteFor: string | null;
}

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

  function toPost(accountId: string, note: IncomingNote): RemotePostData {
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
      visibility: note.visibility,
      // Una fecha futura fijaría la publicación arriba del timeline.
      createdAt: new Date(Math.min(published.getTime(), now().getTime())),
      poll: note.poll,
    };
  }

  async function store(
    accountId: string,
    note: IncomingNote,
  ): Promise<RemotePost | null> {
    const data = toPost(accountId, note);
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
      // De quien no seguimos solo interesa lo dirigido a nosotros y, si hay un relay,
      // lo público.
      const wanted = followed || note.mentionsUs;
      if (!wanted && !(note.visibility === 'public' && (await deps.relayActive()))) {
        return;
      }
      const account = existing ?? (await known(actorUri, load));
      if (!account) return;
      const post = await store(account.id, note);
      if (post && note.mentionsUs) {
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
      if (account) await posts.update(toPost(account.id, note));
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
    /**
     * Guarda una publicación que hemos ido a buscar nosotros (conversación o
     * etiqueta). Solo lo que puede leer cualquiera, y nunca de quien está bloqueado.
     */
    async imported(
      note: IncomingNote,
      loadAuthor: AccountLoader,
    ): Promise<RemotePost | null> {
      const author = note.attributedTo;
      if (!author || (await isBlocked(author)) || !acceptable(author, note)) return null;
      if (!isOpen(note.visibility)) return null;
      const account = await known(author, loadAuthor);
      return account ? store(account.id, note) : null;
    },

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
