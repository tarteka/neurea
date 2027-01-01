import { and, eq, gt, lte } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type {
  AccountRepository,
  AvatarRepository,
  SessionRepository,
} from '../domain/ports.ts';
import { avatar, header, localAccount, session } from './identity.schema.ts';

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
      await db
        .update(localAccount)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(localAccount.id, accountId));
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
