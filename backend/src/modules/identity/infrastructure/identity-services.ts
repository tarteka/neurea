import type { LinkVerifier, ProfilePublisher } from '../domain/ports.ts';
import type { Database } from '../../../shared/db/client.ts';
import { accountUseCases } from '../application/accounts.ts';
import { createLoginThrottle } from '../application/login-throttle.ts';
import { profileUseCases } from '../application/profile.ts';
import { sessionUseCases } from '../application/sessions.ts';
import { twoFactorUseCases } from '../application/two-factor.ts';
import { keyCipher } from '../../../shared/crypto/key-cipher.ts';
import { argon2Hasher } from './argon2-hasher.ts';
import {
  drizzleAccountRepository,
  drizzleImageRepository,
  drizzleSessionRepository,
  drizzleTwoFactorRepository,
} from './drizzle-repositories.ts';
import { avatar, header } from './identity.schema.ts';
import { sharpAvatarProcessor, sharpHeaderProcessor } from './sharp-avatar-processor.ts';

export function createIdentityServices(
  db: Database,
  keyEncryptionKey: string,
  publisher?: ProfilePublisher,
  verifyLink?: LinkVerifier,
) {
  const accounts = drizzleAccountRepository(db);
  const sessions = drizzleSessionRepository(db);
  const hasher = argon2Hasher;
  const throttle = createLoginThrottle();
  const twoFactor = twoFactorUseCases({
    accounts,
    repository: drizzleTwoFactorRepository(db),
    cipher: keyCipher(keyEncryptionKey),
    hasher,
    throttle,
    // Aparte del límite por cliente: con la contraseña robada y muchas IP, no basta.
    codeThrottle: createLoginThrottle(),
  });
  return {
    accounts: accountUseCases({ accounts, sessions, hasher }),
    sessions: sessionUseCases({
      accounts,
      sessions,
      hasher,
      throttle,
      secondFactor: twoFactor,
    }),
    twoFactor,
    profile: profileUseCases({
      accounts,
      avatars: drizzleImageRepository(db, avatar),
      processor: sharpAvatarProcessor,
      headers: drizzleImageRepository(db, header),
      headerProcessor: sharpHeaderProcessor,
      ...(verifyLink && { verifyLink }),
      ...(publisher && { publisher }),
    }),
  };
}

export type IdentityServices = ReturnType<typeof createIdentityServices>;
