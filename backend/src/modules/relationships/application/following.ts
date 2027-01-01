import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type { IsBlocked } from '../../moderation/domain/block.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import type { FollowingRepository, FollowPublisher } from '../domain/following.ts';

export function followingUseCases(deps: {
  accounts: RemoteAccountRepository;
  following: FollowingRepository;
  publisher: FollowPublisher;
  isBlocked: IsBlocked;
}) {
  const { accounts, following, publisher } = deps;
  const account = async (id: string) => {
    const found = await accounts.findById(id);
    if (!found) throw new NotFoundError('No se conoce esa cuenta.');
    return found;
  };

  return {
    async follow(accountId: string): Promise<void> {
      const target = await account(accountId);
      if (await deps.isBlocked(target.actorUri)) {
        throw new InvalidInputError('Esa cuenta está bloqueada.', 'account_blocked');
      }
      const followUri = await publisher.createFollowUri();
      // Se guarda antes de enviar: la respuesta puede llegar enseguida.
      if (await following.add(target.id, followUri)) {
        await publisher.follow(target, followUri);
      }
    },
    async unfollow(accountId: string): Promise<void> {
      const target = await account(accountId);
      const current = await following.find(target.id);
      if (!current) return;
      await following.remove(target.id);
      await publisher.unfollow(target, current.followUri);
    },
  };
}
