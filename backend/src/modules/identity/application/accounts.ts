import {
  AccountAlreadyExistsError,
  assertValidPassword,
  assertValidUsername,
  InvalidInputError,
} from '../domain/account.ts';
import type {
  AccountRepository,
  PasswordHasher,
  SessionRepository,
} from '../domain/ports.ts';

export function accountUseCases(deps: {
  accounts: AccountRepository;
  sessions: SessionRepository;
  hasher: PasswordHasher;
}) {
  const { accounts, sessions, hasher } = deps;
  return {
    async create(username: string, password: string): Promise<void> {
      assertValidUsername(username);
      assertValidPassword(password);
      if (!(await accounts.create(username, await hasher.hash(password)))) {
        throw new AccountAlreadyExistsError();
      }
    },
    /** Cambiar la contraseña cierra todas las sesiones. */
    async changePassword(password: string): Promise<void> {
      assertValidPassword(password);
      const account = await accounts.findCredentials();
      if (!account)
        throw new InvalidInputError('Todavía no hay ninguna cuenta.', 'no_account');
      await accounts.setPasswordHash(account.accountId, await hasher.hash(password));
      await sessions.deleteAll(account.accountId);
    },
  };
}
