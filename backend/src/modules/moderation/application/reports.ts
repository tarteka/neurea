import { NotFoundError } from '../../../shared/domain/errors.ts';
import type {
  RemoteAccount,
  RemoteAccountRepository,
} from '../../accounts/domain/remote-account.ts';

export interface ReportPublisher {
  report(account: RemoteAccount, comment: string): Promise<void>;
}

/** Avisa a los moderadores del servidor de una cuenta. Allí se decide qué hacer. */
export function reportUseCases(deps: {
  accounts: RemoteAccountRepository;
  publisher: ReportPublisher;
}) {
  return {
    async report(id: string, comment: string): Promise<void> {
      const account = await deps.accounts.findById(id);
      if (!account) throw new NotFoundError('No se conoce esa cuenta.');
      await deps.publisher.report(account, comment.trim());
    },
  };
}
