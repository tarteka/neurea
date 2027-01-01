import type { LinkVerifier, ProfilePublisher } from '../domain/ports.ts';
import type { Database } from '../../../shared/db/client.ts';
import { accountUseCases } from '../application/accounts.ts';
import { createLoginThrottle } from '../application/login-throttle.ts';
import { profileUseCases } from '../application/profile.ts';
import { sessionUseCases } from '../application/sessions.ts';
import { argon2Hasher } from './argon2-hasher.ts';
import {
  drizzleAccountRepository,
  drizzleImageRepository,
  drizzleSessionRepository,
} from './drizzle-repositories.ts';
import { avatar, header } from './identity.schema.ts';
import { sharpAvatarProcessor, sharpHeaderProcessor } from './sharp-avatar-processor.ts';

export function createIdentityServices(
  db: Database,
  publisher?: ProfilePublisher,
  verifyLink?: LinkVerifier,
) {
  const accounts = drizzleAccountRepository(db);
  const sessions = drizzleSessionRepository(db);
  const hasher = argon2Hasher;
  return {
    accounts: accountUseCases({ accounts, sessions, hasher }),
    sessions: sessionUseCases({
      accounts,
      sessions,
      hasher,
      throttle: createLoginThrottle(),
    }),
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
