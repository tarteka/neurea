import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import type { FollowerPublisher, FollowerRepository } from '../domain/follower.ts';

export function followerUseCases(deps: {
  accounts: RemoteAccountRepository;
  followers: FollowerRepository;
  publisher: FollowerPublisher;
}) {
  const { accounts, followers, publisher } = deps;

  async function find(accountId: string) {
    const account = await accounts.findById(accountId);
    const follower = account && (await followers.find(account.actorUri));
    if (!follower) throw new NotFoundError('Esa cuenta no te sigue.');
    return follower;
  }

  return {
    async approve(accountId: string): Promise<void> {
      const follower = await find(accountId);
      if (follower.state === 'accepted') return;
      await followers.save({ ...follower, state: 'accepted' });
      await publisher.accept(follower);
    },
    /** Rechaza una solicitud o expulsa a quien ya seguía. */
    async remove(accountId: string): Promise<void> {
      const follower = await find(accountId);
      // Primero se quita: ya no debe recibir nada aunque falle el aviso.
      await followers.remove(follower.actorUri);
      await publisher.reject(follower);
    },
  };
}
