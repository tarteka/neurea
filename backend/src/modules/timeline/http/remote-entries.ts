/** Presentación de publicaciones remotas: autor y lo que hemos hecho con ellas. */
import type {
  RemoteAccount,
  RemoteAccountRepository,
} from '../../accounts/domain/remote-account.ts';
import {
  type Filter,
  filterMatcher,
  readableText,
} from '../../moderation/domain/filter.ts';
import type { BookmarkRepository } from '../../posts/domain/bookmark.ts';
import { withoutEmojiImages } from '../../../shared/html/emojis.ts';
import { presentAccount, withoutFiles } from '../../accounts/http/present.ts';
import {
  type LinkCardUseCases,
  presentCard,
} from '../../posts/application/link-cards.ts';
import { isClosed, type RemotePoll } from '../../posts/domain/poll.ts';
import { firstLink } from '../../posts/domain/link-card.ts';
import type { ReactionRepository } from '../../posts/domain/reaction.ts';
import type { RemotePost, RemotePostRepository } from '../../posts/domain/remote-post.ts';
import { isOpen } from '../../posts/domain/visibility.ts';

/** El «RE: enlace» que ponen para quien no entiende de citas. */
const QUOTE_FALLBACK = /<(p|span) class="quote-inline">[\s\S]*?<\/\1>/g;

/** Lo votado desde aquí se cuenta aunque su servidor aún no lo haya dicho. */
function pollView(poll: RemotePoll, ownVotes: number[] | null) {
  return {
    ...poll,
    closed: poll.closed || isClosed(poll),
    ownVotes,
  };
}

/** Lo que se enseña de una publicación nuestra dentro de la que la cita. */
export interface OwnQuoted {
  postId: string;
  own: true;
  contentHtml: string;
  emojis: [];
  contentWarning: string | null;
  url: string;
  hasAttachments: false;
  attachments: { url: string; mediaType: string; description: string }[];
  sensitive: boolean;
  createdAt: string;
  author: {
    id: '';
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    emojis: [];
  };
}

export interface RemoteRef {
  post: RemotePost;
  /** Id de la entrada: el de la publicación o el de la republicación. */
  entryId: string;
  boostedById?: string;
}

export function remotePresenter(deps: {
  /** El de esta instancia: a uno mismo no se le menciona al contestar. */
  origin: string;
  accounts: RemoteAccountRepository;
  posts: Pick<RemotePostRepository, 'findByUri'>;
  /** Una publicación nuestra citada, si la dirección lo es y cualquiera puede leerla. */
  ownQuoted: (uri: string) => Promise<OwnQuoted | null>;
  /** Cuentas que no se deben ver, tampoco citadas. */
  hiddenAccountIds: () => Promise<string[]>;
  reactions: ReactionRepository;
  cards: LinkCardUseCases;
  bookmarks: BookmarkRepository;
  filters: () => Promise<Filter[]>;
  /** Medidas de moderación que afectan a cómo se muestra. */
  measures: () => Promise<
    (actorUri: string) => { sensitive: boolean; rejectMedia: boolean }
  >;
}) {
  return async (refs: RemoteRef[]) => {
    // Solo se enseña lo citado con permiso y que pueda leer cualquiera.
    const quoted = new Map<string, RemotePost>();
    const own = new Map<string, OwnQuoted>();
    for (const { post } of refs) {
      if (!post.quoteApproved || !post.quoteUri) continue;
      const mine = await deps.ownQuoted(post.quoteUri);
      if (mine) {
        own.set(post.quoteUri, mine);
        continue;
      }
      const target = await deps.posts.findByUri(post.quoteUri);
      if (target && !target.deletedAt && isOpen(target.visibility)) {
        quoted.set(post.quoteUri, target);
      }
    }
    const quotedBy = (post: RemotePost) =>
      post.quoteApproved && post.quoteUri ? quoted.get(post.quoteUri) : undefined;
    const ownBy = (post: RemotePost) =>
      post.quoteApproved && post.quoteUri ? own.get(post.quoteUri) : undefined;
    const hidden = new Set(quoted.size ? await deps.hiddenAccountIds() : []);
    const ids = [
      ...refs.flatMap((ref) => [ref.post.accountId, ref.boostedById ?? []]).flat(),
      ...[...quoted.values()].map((post) => post.accountId),
    ];
    const accounts = new Map<string, RemoteAccount>(
      (await deps.accounts.findByIds([...new Set(ids)])).map((a) => [a.id, a]),
    );
    const reactions = await deps.reactions.forPosts(refs.map((ref) => ref.post.id));
    const has = (postId: string, kind: string) =>
      reactions.some((r) => r.postId === postId && r.kind === kind);
    const bookmarked = await deps.bookmarks.among(refs.map((ref) => ref.post.id));
    const measures = await deps.measures();
    const match = filterMatcher(await deps.filters());
    const words = (post: RemotePost) => [
      post.contentWarning ?? '',
      readableText(post.contentHtml),
      ...post.attachments.map((file) => file.description),
      ...(post.poll?.options.map((option) => option.name) ?? []),
    ];
    // Un filtro afecta también a lo que se cita.
    const filtered = (post: RemotePost) => {
      const target = quotedBy(post);
      const found = match([...words(post), ...(target ? words(target) : [])]);
      return found && { phrase: found.phrase, action: found.action };
    };
    const of = (id: string) => measures(accounts.get(id)?.actorUri ?? '');
    // Con adjuntos, o de quien no se admiten archivos, no hay vista previa.
    const link = (post: RemotePost) =>
      post.hasAttachments || of(post.accountId).rejectMedia
        ? null
        : // El «RE: enlace» de una cita que se enseña no lleva vista previa.
          firstLink(
            quotedBy(post) || ownBy(post)
              ? post.contentHtml.replace(QUOTE_FALLBACK, '')
              : post.contentHtml,
          );
    const cards = await deps.cards.forUrls(refs.flatMap((ref) => link(ref.post) ?? []));
    const account = (id: string) => {
      const found = accounts.get(id);
      if (!found) return found;
      const shown = presentAccount(found);
      return of(id).rejectMedia ? withoutFiles(shown) : shown;
    };

    /** El texto y los archivos, según las medidas sobre su autor. */
    const body = (post: RemotePost) => {
      const { rejectMedia, sensitive } = of(post.accountId);
      return {
        // De quien no se admiten archivos, el emoticono queda como texto.
        contentHtml: rejectMedia
          ? withoutEmojiImages(post.contentHtml)
          : post.contentHtml,
        emojis: rejectMedia ? [] : post.emojis,
        contentWarning: post.contentWarning,
        url: post.url,
        hasAttachments: post.hasAttachments,
        attachments: rejectMedia ? [] : post.attachments,
        sensitive: post.sensitive || sensitive,
        createdAt: post.createdAt.toISOString(),
        author: account(post.accountId),
      };
    };
    const quote = (post: RemotePost) => {
      const mine = ownBy(post);
      if (mine) return { state: 'accepted' as const, post: mine };
      const target = quotedBy(post);
      if (!target) return null;
      if (hidden.has(target.accountId)) return { state: 'hidden' as const };
      const shown = body(target);
      return shown.author
        ? {
            state: 'accepted' as const,
            post: { ...shown, author: shown.author, postId: target.id },
          }
        : null;
    };

    return ({ post, entryId, boostedById }: RemoteRef) => ({
      kind: 'remote' as const,
      id: entryId,
      postId: post.id,
      ...body(post),
      card: presentCard(cards.get(link(post) ?? '')),
      visibility: post.visibility,
      // A quién más se contesta: ni a uno mismo ni dos veces al autor.
      mentions: post.mentions
        .filter(
          ({ actorUri }) =>
            !actorUri.startsWith(`${deps.origin}/`) &&
            actorUri !== accounts.get(post.accountId)?.actorUri,
        )
        .map(({ handle }) => handle),
      quote: quote(post),
      boostedBy: boostedById ? account(boostedById) : undefined,
      liked: has(post.id, 'like'),
      boosted: has(post.id, 'boost'),
      bookmarked: bookmarked.has(post.id),
      filtered: filtered(post),
      poll: post.poll && pollView(post.poll, post.ownVotes),
    });
  };
}
