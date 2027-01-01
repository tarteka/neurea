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
import type { RemotePost } from '../../posts/domain/remote-post.ts';

/** Lo votado desde aquí se cuenta aunque su servidor aún no lo haya dicho. */
function pollView(poll: RemotePoll, ownVotes: number[] | null) {
  return {
    ...poll,
    closed: poll.closed || isClosed(poll),
    ownVotes,
  };
}

export interface RemoteRef {
  post: RemotePost;
  /** Id de la entrada: el de la publicación o el de la republicación. */
  entryId: string;
  boostedById?: string;
}

export function remotePresenter(deps: {
  accounts: RemoteAccountRepository;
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
    const ids = refs.flatMap((ref) => [ref.post.accountId, ref.boostedById ?? []]).flat();
    const accounts = new Map<string, RemoteAccount>(
      (await deps.accounts.findByIds([...new Set(ids)])).map((a) => [a.id, a]),
    );
    const reactions = await deps.reactions.forPosts(refs.map((ref) => ref.post.id));
    const has = (postId: string, kind: string) =>
      reactions.some((r) => r.postId === postId && r.kind === kind);
    const bookmarked = await deps.bookmarks.among(refs.map((ref) => ref.post.id));
    const measures = await deps.measures();
    const match = filterMatcher(await deps.filters());
    const filtered = (post: RemotePost) => {
      const found = match([
        post.contentWarning ?? '',
        readableText(post.contentHtml),
        ...post.attachments.map((file) => file.description),
        ...(post.poll?.options.map((option) => option.name) ?? []),
      ]);
      return found && { phrase: found.phrase, action: found.action };
    };
    const of = (id: string) => measures(accounts.get(id)?.actorUri ?? '');
    // Con adjuntos, o de quien no se admiten archivos, no hay vista previa.
    const link = (post: RemotePost) =>
      post.hasAttachments || of(post.accountId).rejectMedia
        ? null
        : firstLink(post.contentHtml);
    const cards = await deps.cards.forUrls(refs.flatMap((ref) => link(ref.post) ?? []));
    const account = (id: string) => {
      const found = accounts.get(id);
      if (!found) return found;
      const shown = presentAccount(found);
      return of(id).rejectMedia ? withoutFiles(shown) : shown;
    };

    return ({ post, entryId, boostedById }: RemoteRef) => ({
      kind: 'remote' as const,
      id: entryId,
      postId: post.id,
      // De quien no se admiten archivos, el emoticono queda como texto.
      contentHtml: of(post.accountId).rejectMedia
        ? withoutEmojiImages(post.contentHtml)
        : post.contentHtml,
      emojis: of(post.accountId).rejectMedia ? [] : post.emojis,
      card: presentCard(cards.get(link(post) ?? '')),
      contentWarning: post.contentWarning,
      url: post.url,
      visibility: post.visibility,
      hasAttachments: post.hasAttachments,
      attachments: of(post.accountId).rejectMedia ? [] : post.attachments,
      sensitive: post.sensitive || of(post.accountId).sensitive,
      createdAt: post.createdAt.toISOString(),
      author: account(post.accountId),
      boostedBy: boostedById ? account(boostedById) : undefined,
      liked: has(post.id, 'like'),
      boosted: has(post.id, 'boost'),
      bookmarked: bookmarked.has(post.id),
      filtered: filtered(post),
      poll: post.poll && pollView(post.poll, post.ownVotes),
    });
  };
}
