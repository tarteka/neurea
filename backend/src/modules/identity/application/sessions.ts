import { createHash, randomBytes } from 'node:crypto';
import { PASSWORD_MAX_LENGTH } from '../domain/account.ts';
import type {
  AccountRepository,
  PasswordHasher,
  SessionRepository,
} from '../domain/ports.ts';
import type { LoginThrottle } from './login-throttle.ts';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

/** En la base de datos solo se guarda el hash del token. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function sessionUseCases(deps: {
  accounts: AccountRepository;
  sessions: SessionRepository;
  hasher: PasswordHasher;
  throttle: LoginThrottle;
  now?: () => Date;
}) {
  const { accounts, sessions, hasher, throttle, now = () => new Date() } = deps;
  // Se verifica contra él cuando el usuario no existe, para tardar lo mismo.
  let decoy: Promise<string> | undefined;

  return {
    /** Devuelve el token de la nueva sesión, o null si las credenciales fallan. */
    async login(username: string, password: string, client: string) {
      throttle.attempt(client);
      if (password.length > PASSWORD_MAX_LENGTH * 2) return null;

      const account = await accounts.findCredentials();
      const matches = account?.username === username.toLowerCase();
      decoy ??= hasher.hash(randomBytes(32).toString('hex'));
      const valid = await hasher.verify(
        password,
        matches ? account.passwordHash : await decoy,
      );
      if (!account || !matches || !valid) return null;

      throttle.succeeded(client);
      const token = randomBytes(32).toString('base64url');
      await sessions.deleteExpired(now());
      await sessions.create({
        tokenHash: hashToken(token),
        accountId: account.accountId,
        expiresAt: new Date(now().getTime() + SESSION_TTL_SECONDS * 1000),
      });
      return token;
    },
    authenticate(token: string): Promise<string | null> {
      return sessions.findAccountId(hashToken(token), now());
    },
    logout(token: string): Promise<void> {
      return sessions.delete(hashToken(token));
    },
  };
}
