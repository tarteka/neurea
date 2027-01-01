import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import type { FollowingRepository } from '../../relationships/domain/following.ts';
import { parseDomain } from '../domain/block.ts';
import {
  effective,
  type Measures,
  type RestrictionRepository,
} from '../domain/restriction.ts';
import type { moderationUseCases } from './moderation.ts';

export interface AccountMeasures extends Measures {
  blocked: boolean;
}

export function restrictionUseCases(deps: {
  restrictions: RestrictionRepository;
  moderation: ReturnType<typeof moderationUseCases>;
  accounts: RemoteAccountRepository;
  following: FollowingRepository;
}) {
  const { restrictions, moderation, accounts, following } = deps;
  const none = { silenced: false, sensitive: false, rejectMedia: false };

  async function set(
    target: { kind: 'account' | 'domain'; value: string; label: string },
    { blocked, ...measures }: AccountMeasures,
    block: () => Promise<unknown>,
  ): Promise<void> {
    const current = (await moderation.list()).find(
      (b) => b.kind === target.kind && b.value === target.value,
    );
    if (blocked && !current) await block();
    if (!blocked && current) await moderation.unblock(current.id);
    if (Object.values(measures).some(Boolean)) {
      await restrictions.save({ ...target, ...measures });
    } else {
      await restrictions.remove(target.kind, target.value);
    }
  }

  async function known(id: string) {
    const account = await accounts.findById(id);
    if (!account) throw new NotFoundError('No se conoce esa cuenta.');
    return account;
  }

  return {
    async setAccount(id: string, measures: AccountMeasures): Promise<void> {
      const account = await known(id);
      await set(
        { kind: 'account', value: account.actorUri, label: `@${account.handle}` },
        measures,
        () => moderation.blockAccount(id),
      );
    },

    async setDomain(input: string, measures: AccountMeasures): Promise<void> {
      const domain = parseDomain(input);
      await set({ kind: 'domain', value: domain, label: domain }, measures, () =>
        moderation.blockDomain(domain),
      );
      if (!Object.values(measures).some(Boolean)) {
        await restrictions.setReason(domain, '');
      }
    },

    async setReason(input: string, reason: string): Promise<void> {
      await restrictions.setReason(parseDomain(input), reason.trim());
    },

    /** Lo puesto sobre esa cuenta en concreto. */
    async account(id: string): Promise<AccountMeasures> {
      const { actorUri } = await known(id);
      const own = (await restrictions.list()).find(
        (r) => r.kind === 'account' && r.value === actorUri,
      );
      const blocked = (await moderation.list()).some((b) => b.value === actorUri);
      const { silenced, sensitive, rejectMedia } = own ?? none;
      return { blocked, silenced, sensitive, rejectMedia };
    },

    /** Todo lo que tiene alguna medida, junto a las instancias conocidas. */
    async overview() {
      const blocks = await moderation.list();
      const rules = await restrictions.list();
      const known = await accounts.listActorUris();
      const reasons = await restrictions.reasons();
      const key = (r: { kind: string; value: string }) => `${r.kind} ${r.value}`;
      const targets = new Map([...blocks, ...rules].map((r) => [key(r), r]));
      // Para enseñar las cuentas con su nombre y su imagen, como en el resto.
      const ids = known
        .filter((a) => targets.has(`account ${a.actorUri}`))
        .map((a) => a.id);
      const shown = new Map((await accounts.findByIds(ids)).map((a) => [a.actorUri, a]));
      const items = [...targets.values()].map(({ kind, value, label }) => {
        const rule = rules.find((r) => r.kind === kind && r.value === value);
        const { silenced, sensitive, rejectMedia } = rule ?? none;
        return {
          kind,
          label,
          accountId: known.find((a) => a.actorUri === value)?.id ?? null,
          displayName: shown.get(value)?.displayName ?? '',
          avatarUrl: shown.get(value)?.avatarUrl ?? null,
          emojis: shown.get(value)?.emojis ?? [],
          bot: shown.get(value)?.bot ?? false,
          blocked: blocks.some((b) => b.kind === kind && b.value === value),
          silenced,
          sensitive,
          rejectMedia,
          reason: kind === 'domain' ? (reasons.get(label) ?? '') : '',
        };
      });
      const domains = new Map<string, number>();
      for (const { actorUri } of known) {
        const { hostname: host } = new URL(actorUri);
        domains.set(host, (domains.get(host) ?? 0) + 1);
      }
      return {
        items,
        instances: [...domains]
          .map(([domain, total]) => ({ domain, accounts: total }))
          .sort((a, b) => b.accounts - a.accounts || a.domain.localeCompare(b.domain)),
      };
    },

    /** Ids de las cuentas a ocultar: en todas partes, o solo en lo público. */
    async silencedIds(): Promise<{ everywhere: string[]; publicly: string[] }> {
      const rules = await restrictions.list();
      const everywhere: string[] = [];
      const publicly: string[] = [];
      if (rules.some((r) => r.silenced)) {
        for (const { id, actorUri } of await accounts.listActorUris()) {
          const measures = effective(rules, actorUri);
          if (measures.accountSilenced) everywhere.push(id);
          if (measures.silenced) publicly.push(id);
        }
      }
      return { everywhere, publicly };
    },

    /** ¿Se callan sus avisos? */
    async mutes(accountId: string): Promise<boolean> {
      const account = await accounts.findById(accountId);
      if (!account) return false;
      const measures = effective(await restrictions.list(), account.actorUri);
      if (measures.accountSilenced) return true;
      return measures.silenced && !(await following.find(accountId));
    },

    /** Para presentar muchas cuentas de una vez. */
    async lookup() {
      const rules = await restrictions.list();
      return (actorUri: string) => effective(rules, actorUri);
    },
  };
}
