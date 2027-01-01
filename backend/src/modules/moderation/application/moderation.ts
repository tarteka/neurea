import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import type { NotificationRepository } from '../../notifications/domain/notification.ts';
import type { FollowerRepository } from '../../relationships/domain/follower.ts';
import type { FollowingRepository } from '../../relationships/domain/following.ts';
import { type BlockRepository, matchesBlock, parseDomain } from '../domain/block.ts';

export function moderationUseCases(deps: {
  blocks: BlockRepository;
  accounts: RemoteAccountRepository;
  followers: FollowerRepository;
  following: FollowingRepository;
  notifications: NotificationRepository;
  ownHost: string;
}) {
  const { blocks, accounts, followers, following, notifications } = deps;

  const isBlocked = async (uri: string) => matchesBlock(await blocks.list(), uri);

  /**
   * Corta la relación sin avisar: al bloqueado no se le envía nada, tampoco un
   * `Undo` ni un `Reject`.
   */
  async function sever(): Promise<void> {
    const current = await blocks.list();
    const everyone = [...(await followers.list()), ...(await followers.list('pending'))];
    for (const follower of everyone) {
      if (matchesBlock(current, follower.actorUri)) {
        await followers.remove(follower.actorUri);
      }
    }
    const followed = await accounts.findByIds(
      (await following.list()).map((entry) => entry.accountId),
    );
    for (const account of followed) {
      if (matchesBlock(current, account.actorUri)) await following.remove(account.id);
    }
    const notifying = await accounts.findByIds(await notifications.accountIds());
    await notifications.removeByAccounts(
      notifying.filter((a) => matchesBlock(current, a.actorUri)).map((a) => a.id),
    );
  }

  return {
    isBlocked,
    list: () => blocks.list(),
    /** Ids de las cuentas conocidas que están bloqueadas. */
    async blockedAccountIds(): Promise<string[]> {
      const current = await blocks.list();
      if (!current.length) return [];
      return (await accounts.listActorUris())
        .filter((account) => matchesBlock(current, account.actorUri))
        .map((account) => account.id);
    },
    async blockAccount(accountId: string) {
      const account = await accounts.findById(accountId);
      if (!account) throw new NotFoundError('No se conoce esa cuenta.');
      const block = await blocks.add({
        kind: 'account',
        value: account.actorUri,
        label: `@${account.handle}`,
      });
      await sever();
      return block;
    },
    async blockDomain(input: string) {
      const domain = parseDomain(input);
      if (matchesBlock([{ ...pseudo, value: domain }], `https://${deps.ownHost}`)) {
        throw new InvalidInputError(
          'No puedes bloquear tu propio dominio.',
          'own_domain',
        );
      }
      const block = await blocks.add({ kind: 'domain', value: domain, label: domain });
      await sever();
      return block;
    },
    unblock: (id: string) => blocks.remove(id),
  };
}

const pseudo = { id: '', kind: 'domain' as const, label: '', createdAt: new Date(0) };
