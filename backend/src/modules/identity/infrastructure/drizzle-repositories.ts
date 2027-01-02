import { and, eq, gt, lt, lte, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type {
  AccountRepository,
  AvatarRepository,
  SessionRepository,
  TwoFactorRepository,
} from '../domain/ports.ts';
import { oauthCode, oauthToken } from '../../mastodon/infrastructure/oauth.schema.ts';
import { avatar, header, localAccount, session, twoFactor } from './identity.schema.ts';

export function drizzleAccountRepository(db: Database): AccountRepository {
  return {
    async create(username, passwordHash) {
      const rows = await db
        .insert(localAccount)
        .values({ username, passwordHash })
        .onConflictDoNothing()
        .returning({ id: localAccount.id });
      return rows.length === 1;
    },
    async findCredentials() {
      const [row] = await db
        .select({
          accountId: localAccount.id,
          username: localAccount.username,
          passwordHash: localAccount.passwordHash,
        })
        .from(localAccount);
      return row ?? null;
    },
    async setPasswordHash(accountId, passwordHash) {
      // Con la contraseña nueva, las aplicaciones autorizadas dejan de tener acceso.
      await db.transaction(async (tx) => {
        await tx
          .update(localAccount)
          .set({ passwordHash, updatedAt: new Date() })
          .where(eq(localAccount.id, accountId));
        await tx.delete(oauthCode).where(eq(oauthCode.accountId, accountId));
        await tx.delete(oauthToken).where(eq(oauthToken.accountId, accountId));
      });
    },
    async findProfile() {
      const [row] = await db
        .select({
          id: localAccount.id,
          createdAt: localAccount.createdAt,
          username: localAccount.username,
          displayName: localAccount.displayName,
          bio: localAccount.bio,
          avatarUpdatedAt: avatar.updatedAt,
          manuallyApprovesFollowers: localAccount.manuallyApprovesFollowers,
          quotePolicy: localAccount.quotePolicy,
          fields: localAccount.fields,
          headerUpdatedAt: header.updatedAt,
        })
        .from(localAccount)
        .leftJoin(avatar, eq(avatar.accountId, localAccount.id))
        .leftJoin(header, eq(header.accountId, localAccount.id));
      return row ?? null;
    },
    async updateProfile(accountId, changes) {
      await db
        .update(localAccount)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(localAccount.id, accountId));
    },
  };
}

export function drizzleSessionRepository(db: Database): SessionRepository {
  return {
    async create(values) {
      await db.insert(session).values(values);
    },
    async findAccountId(tokenHash, now) {
      const [row] = await db
        .select({ accountId: session.accountId })
        .from(session)
        .where(and(eq(session.tokenHash, tokenHash), gt(session.expiresAt, now)));
      return row?.accountId ?? null;
    },
    async delete(tokenHash) {
      await db.delete(session).where(eq(session.tokenHash, tokenHash));
    },
    async deleteAll(accountId) {
      await db.delete(session).where(eq(session.accountId, accountId));
    },
    async deleteExpired(now) {
      await db.delete(session).where(lte(session.expiresAt, now));
    },
  };
}

export function drizzleTwoFactorRepository(db: Database): TwoFactorRepository {
  const own = (accountId: string) => eq(twoFactor.accountId, accountId);
  return {
    async find(accountId) {
      const [row] = await db.select().from(twoFactor).where(own(accountId));
      if (!row) return null;
      return {
        encryptedSecret: row.encryptedSecret,
        enabled: row.enabledAt !== null,
        recoveryCodesLeft: row.recoveryHashes.length,
      };
    },
    async savePending(accountId, encryptedSecret) {
      const values = {
        encryptedSecret,
        enabledAt: null,
        lastStep: 0,
        recoveryHashes: [],
      };
      await db
        .insert(twoFactor)
        .values({ accountId, ...values })
        .onConflictDoUpdate({ target: twoFactor.accountId, set: values });
    },
    async enable(accountId, step, recoveryHashes) {
      await db
        .update(twoFactor)
        .set({ enabledAt: new Date(), lastStep: step, recoveryHashes })
        .where(own(accountId));
    },
    // Las dos comprobaciones van en el propio UPDATE: dos accesos a la vez no cuelan.
    async useStep(accountId, step) {
      const rows = await db
        .update(twoFactor)
        .set({ lastStep: step })
        .where(and(own(accountId), lt(twoFactor.lastStep, step)))
        .returning({ id: twoFactor.accountId });
      return rows.length === 1;
    },
    async useRecoveryCode(accountId, hash) {
      const rows = await db
        .update(twoFactor)
        .set({ recoveryHashes: sql`${twoFactor.recoveryHashes} - ${hash}::text` })
        .where(and(own(accountId), sql`${twoFactor.recoveryHashes} ? ${hash}::text`))
        .returning({ id: twoFactor.accountId });
      return rows.length === 1;
    },
    async delete(accountId) {
      await db.delete(twoFactor).where(own(accountId));
    },
  };
}

/** Avatar o cabecera: las dos tablas tienen la misma forma. */
export function drizzleImageRepository(
  db: Database,
  table: typeof avatar | typeof header,
): AvatarRepository {
  return {
    async save(accountId, contentType, data) {
      const values = { contentType, data: Buffer.from(data), updatedAt: new Date() };
      await db
        .insert(table)
        .values({ accountId, ...values })
        .onConflictDoUpdate({ target: table.accountId, set: values });
    },
    async find() {
      const [row] = await db.select().from(table);
      if (!row) return null;
      return {
        contentType: row.contentType,
        data: new Uint8Array(row.data),
        updatedAt: row.updatedAt,
      };
    },
    async delete(accountId) {
      await db.delete(table).where(eq(table.accountId, accountId));
    },
  };
}
