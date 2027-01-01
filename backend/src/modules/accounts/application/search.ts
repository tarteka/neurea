import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type { IsBlocked } from '../../moderation/domain/block.ts';
import type {
  RemoteAccountRepository,
  RemoteDirectory,
} from '../domain/remote-account.ts';
import { parseSearchQuery } from '../domain/search-query.ts';

export function searchAccount(deps: {
  accounts: RemoteAccountRepository;
  directory: RemoteDirectory;
  isBlocked: IsBlocked;
}) {
  const reject = async (uri: string) => {
    if (await deps.isBlocked(uri)) {
      throw new InvalidInputError(
        'Esa cuenta o su dominio están bloqueados.',
        'account_or_domain_blocked',
      );
    }
  };
  return async (input: string) => {
    const query = parseSearchQuery(input);
    // Antes de consultar: a un dominio bloqueado no sale ninguna petición.
    await reject(
      'url' in query ? query.url.href : `https://${query.handle.split('@')[2]}`,
    );
    const found = await deps.directory.lookup(query);
    if (!found) throw new NotFoundError('No se ha encontrado la cuenta.');
    await reject(found.actorUri);
    return deps.accounts.upsert(found);
  };
}
