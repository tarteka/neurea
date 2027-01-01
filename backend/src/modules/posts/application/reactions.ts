import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import type { IsBlocked } from '../../moderation/domain/block.ts';
import type {
  ReactionKind,
  ReactionPublisher,
  ReactionRepository,
} from '../domain/reaction.ts';
import type { RemotePostRepository } from '../domain/remote-post.ts';
import { isOpen } from '../domain/visibility.ts';

export function reactionUseCases(deps: {
  posts: RemotePostRepository;
  accounts: RemoteAccountRepository;
  reactions: ReactionRepository;
  publisher: ReactionPublisher;
  isBlocked: IsBlocked;
}) {
  const { posts, accounts, reactions, publisher } = deps;

  async function target(postId: string) {
    const post = await posts.findById(postId);
    const author = post && (await accounts.findById(post.accountId));
    if (!post || post.deletedAt || !author) {
      throw new NotFoundError('No existe la publicación.');
    }
    if (await deps.isBlocked(author.actorUri)) {
      throw new InvalidInputError('Esa cuenta está bloqueada.', 'account_blocked');
    }
    return { post, author };
  }

  return {
    async set(postId: string, kind: ReactionKind, active: boolean): Promise<void> {
      const { post, author } = await target(postId);
      const current = await reactions.find(postId, kind);
      // Republicar haría público algo que no lo es.
      if (active && kind === 'boost' && !isOpen(post.visibility)) {
        throw new InvalidInputError(
          'Esta publicación no se puede republicar.',
          'cannot_boost',
        );
      }
      if (active && !current) {
        const activityUri = await publisher.createActivityUri(kind);
        const reaction = { postId, kind, activityUri };
        if (await reactions.add(reaction)) {
          await publisher.react(reaction, post, author);
        }
      } else if (!active && current) {
        await reactions.remove(postId, kind);
        await publisher.undo(current, post, author);
      }
    },
  };
}
