import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type {
  RemoteAccount,
  RemoteAccountRepository,
} from '../../accounts/domain/remote-account.ts';
import type { IsBlocked } from '../../moderation/domain/block.ts';
import type { FollowerRepository } from '../../relationships/domain/follower.ts';
import { isClosed, type PollVoteRepository } from '../domain/poll.ts';
import type { PostRepository } from '../domain/post.ts';
import type { RemotePost, RemotePostRepository } from '../domain/remote-post.ts';
import { isOpen } from '../domain/visibility.ts';

export interface VotePublisher {
  vote(post: RemotePost, author: RemoteAccount, options: string[]): Promise<void>;
}

export function pollUseCases(deps: {
  posts: RemotePostRepository;
  localPosts: Pick<PostRepository, 'findById'>;
  accounts: RemoteAccountRepository;
  votes: PollVoteRepository;
  publisher: VotePublisher;
  isBlocked: IsBlocked;
  followers: Pick<FollowerRepository, 'find'>;
}) {
  const { posts, votes } = deps;

  return {
    /** Votar en una encuesta ajena. Solo una vez. */
    async vote(postId: string, choices: number[]): Promise<void> {
      const post = await posts.findById(postId);
      const author = post && (await deps.accounts.findById(post.accountId));
      if (!post?.poll || post.deletedAt || !author) {
        throw new NotFoundError('No existe la encuesta.');
      }
      if (await deps.isBlocked(author.actorUri)) {
        throw new InvalidInputError('Esa cuenta está bloqueada.', 'account_blocked');
      }
      const { options, multiple, closed } = post.poll;
      if (closed || isClosed(post.poll)) {
        throw new InvalidInputError('La encuesta ya ha terminado.', 'poll_closed');
      }
      const chosen = [...new Set(choices)].sort((a, b) => a - b);
      const valid =
        chosen.length > 0 &&
        (multiple || chosen.length === 1) &&
        chosen.every((i) => options[i] !== undefined);
      if (!valid) {
        throw new InvalidInputError('Elige una opción válida.', 'poll_choice');
      }
      if (!(await posts.saveOwnVotes(postId, chosen))) {
        throw new InvalidInputError('Ya has votado.', 'already_voted');
      }
      await deps.publisher.vote(
        post,
        author,
        chosen.map((i) => options[i]!.name),
      );
    },

    /** Un voto que llega a una encuesta propia. */
    async received(postId: string, actorUri: string, name: string): Promise<void> {
      const post = await deps.localPosts.findById(postId);
      if (!post?.poll || post.deletedAt || isClosed(post.poll)) return;
      const option = post.poll.options.indexOf(name);
      if (option < 0) return;
      // Quien vota recibe después el resultado, con el texto: solo si podía verla.
      const allowed =
        isOpen(post.visibility) ||
        post.mentions.some((mention) => mention.actorUri === actorUri) ||
        (post.visibility === 'followers' &&
          (await deps.followers.find(actorUri))?.state === 'accepted');
      if (!allowed) return;
      await votes.add(postId, actorUri, option, post.poll.multiple);
    },
  };
}
