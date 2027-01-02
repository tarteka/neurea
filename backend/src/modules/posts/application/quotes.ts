/** Citas: el permiso que damos y el que pedimos. */
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import type { IsBlocked } from '../../moderation/domain/block.ts';
import type { FollowerRepository } from '../../relationships/domain/follower.ts';
import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { Post, PostRepository } from '../domain/post.ts';
import type {
  QuoteAuthorization,
  QuoteAuthorizationRepository,
  QuotePolicy,
} from '../domain/quote.ts';
import type { RemotePostRepository } from '../domain/remote-post.ts';
import { isOpen } from '../domain/visibility.ts';

const sameOrigin = (a: string, b: string) =>
  URL.canParse(a) && new URL(a).origin === new URL(b).origin;

export function quoteUseCases(deps: {
  authorizations: QuoteAuthorizationRepository;
  localPosts: Pick<PostRepository, 'findById' | 'setQuote' | 'listByQuoteAuthorization'>;
  /** Vuelve a publicar una propia que cita, con lo que han respondido. */
  answered: (post: Post) => Promise<void>;
  posts: Pick<RemotePostRepository, 'findById' | 'revokeQuote'>;
  accounts: Pick<RemoteAccountRepository, 'findById'>;
  followers: Pick<FollowerRepository, 'find'>;
  policy: () => Promise<QuotePolicy>;
  isBlocked: IsBlocked;
  /** Dirección de una publicación propia, y la inversa. */
  localId: (uri: string) => string | null;
  stampUri: (authorId: string, authorizationId: string) => string;
  /** Avisa de que el permiso ya no vale. */
  revoked: (authorId: string, stampUri: string, actorUri: string) => Promise<void>;
}) {
  const { authorizations, localPosts } = deps;

  /** Publicación propia que puede leer cualquiera, o null. */
  async function quotable(id: string) {
    const post = await localPosts.findById(id);
    return post && !post.deletedAt && isOpen(post.visibility) ? post : null;
  }

  async function allowed(actorUri: string): Promise<boolean> {
    if (await deps.isBlocked(actorUri)) return false;
    const policy = await deps.policy();
    if (policy === 'followers') {
      return (await deps.followers.find(actorUri))?.state === 'accepted';
    }
    return policy === 'anyone';
  }

  /** El permiso para esa cita, dándolo si las reglas lo admiten. */
  async function grant(
    actorUri: string,
    postId: string,
    quotingUri: string,
  ): Promise<QuoteAuthorization | null> {
    const post = await quotable(postId);
    if (!post) return null;
    const current = await authorizations.findFor(postId, quotingUri);
    if (current) {
      return current.actorUri === actorUri && !current.revokedAt ? current : null;
    }
    return (await allowed(actorUri))
      ? authorizations.create({ postId, actorUri, quotingUri })
      : null;
  }

  async function settle(
    post: Post,
    state: 'accepted' | 'rejected',
    stamp: string | null,
  ) {
    const quote = { ...post.quote!, state, authorizationUri: stamp };
    await localPosts.setQuote(post.id, quote);
    await deps.answered({ ...post, quote });
  }

  return {
    localId: deps.localId,

    /**
     * Contestan a nuestra petición de citar. Solo vale lo que diga el autor de lo
     * citado, y el permiso tiene que estar en su servidor.
     */
    async replied(
      actorUri: string,
      postId: string,
      stampUri: string | null,
    ): Promise<void> {
      const post = await localPosts.findById(postId);
      if (!post?.quote || post.deletedAt || post.quote.actorUri !== actorUri) return;
      if (stampUri === null) {
        if (post.quote.state !== 'rejected') await settle(post, 'rejected', null);
        return;
      }
      if (post.quote.state !== 'pending') return;
      if (!sameOrigin(stampUri, actorUri)) return;
      await settle(post, 'accepted', stampUri);
    },

    /** Borran el permiso que nos habían dado. */
    async withdrawn(actorUri: string, stampUri: string): Promise<void> {
      for (const post of await localPosts.listByQuoteAuthorization(stampUri)) {
        if (!post.deletedAt && post.quote?.actorUri === actorUri) {
          await settle(post, 'rejected', null);
        }
      }
    },

    /** Piden permiso: devuelve la dirección del que se concede, o null. */
    async requested(
      actorUri: string,
      quotedUri: string,
      quotingUri: string,
    ): Promise<string | null> {
      const postId = deps.localId(quotedUri);
      const found = postId ? await grant(actorUri, postId, quotingUri) : null;
      const post = found && (await localPosts.findById(found.postId));
      return post ? deps.stampUri(post.authorId, found.id) : null;
    },

    /**
     * ¿Se puede enseñar esta cita a una publicación nuestra? Con el formato de
     * Mastodon, solo con el permiso que dimos; con los antiguos, que no lo piden, si
     * las reglas lo admiten, y queda anotada para poder retirarla.
     */
    async approves(quote: {
      actorUri: string;
      postId: string;
      quotingUri: string;
      authorizationUri: string | null;
      legacy: boolean;
    }): Promise<boolean> {
      const { actorUri, postId, quotingUri } = quote;
      if (quote.legacy) return (await grant(actorUri, postId, quotingUri)) !== null;
      const post = await quotable(postId);
      const found = post && (await authorizations.findFor(postId, quotingUri));
      return (
        !!found &&
        found.actorUri === actorUri &&
        !found.revokedAt &&
        quote.authorizationUri === deps.stampUri(post.authorId, found.id)
      );
    },

    /** El permiso vigente, para publicarlo. */
    async find(id: string) {
      const found = await authorizations.find(id);
      if (!found || found.revokedAt) return null;
      const post = await quotable(found.postId);
      return post ? { ...found, authorId: post.authorId } : null;
    },

    /** Deja de enseñarse aquí y se avisa para que la quiten en los demás sitios. */
    async revoke(remotePostId: string): Promise<void> {
      const quoting = await deps.posts.findById(remotePostId);
      const postId = quoting?.quoteUri ? deps.localId(quoting.quoteUri) : null;
      const post = postId ? await localPosts.findById(postId) : null;
      const author = quoting && (await deps.accounts.findById(quoting.accountId));
      if (!quoting || !post || !author) {
        throw new NotFoundError('Esa publicación no cita ninguna tuya.');
      }
      const found =
        (await authorizations.findFor(post.id, quoting.uri)) ??
        (await authorizations.create({
          postId: post.id,
          actorUri: author.actorUri,
          quotingUri: quoting.uri,
        }));
      await authorizations.revoke(found.id);
      await deps.posts.revokeQuote(quoting.id);
      await deps.revoked(
        post.authorId,
        deps.stampUri(post.authorId, found.id),
        author.actorUri,
      );
    },
  };
}

export type QuoteUseCases = ReturnType<typeof quoteUseCases>;
