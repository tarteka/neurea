import {
  and,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  sql,
} from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { OAuthRepository } from '../domain/ports.ts';
import { oauthApp, oauthCode, oauthToken } from './oauth.schema.ts';

export function drizzleOAuthRepository(db: Database): OAuthRepository {
  /** Sin autorización del dueño; lo que pida la propia aplicación no cuenta. */
  const unused = () =>
    notExists(
      db
        .select({ one: sql`1` })
        .from(oauthToken)
        .where(and(eq(oauthToken.appId, oauthApp.id), isNotNull(oauthToken.accountId))),
    );

  return {
    async createApp(app) {
      const [row] = await db.insert(oauthApp).values(app).returning();
      return row!;
    },
    async findApp(clientId) {
      const [row] = await db
        .select()
        .from(oauthApp)
        .where(eq(oauthApp.clientId, clientId));
      return row ?? null;
    },
    async findAppById(id) {
      const [row] = await db.select().from(oauthApp).where(eq(oauthApp.id, id));
      return row ?? null;
    },
    async countApps() {
      const [row] = await db.select({ total: count() }).from(oauthApp);
      return row!.total;
    },
    async removeUnusedApps(before) {
      await db.delete(oauthApp).where(and(lt(oauthApp.createdAt, before), unused()));
    },
    async removeOldestUnusedApp() {
      const oldest = db
        .select({ id: oauthApp.id })
        .from(oauthApp)
        .where(unused())
        .orderBy(oauthApp.createdAt)
        .limit(1);
      await db.delete(oauthApp).where(inArray(oauthApp.id, oldest));
    },
    async saveCode(code) {
      await db.delete(oauthCode).where(lt(oauthCode.expiresAt, new Date()));
      await db.insert(oauthCode).values(code);
    },
    async takeCode(codeHash) {
      const [row] = await db
        .delete(oauthCode)
        .where(eq(oauthCode.codeHash, codeHash))
        .returning();
      return row ?? null;
    },
    async saveToken(tokenHash, grant) {
      if (!grant.accountId) {
        await db
          .delete(oauthToken)
          .where(and(eq(oauthToken.appId, grant.appId), isNull(oauthToken.accountId)));
      }
      const [row] = await db
        .insert(oauthToken)
        .values({ tokenHash, ...grant })
        .returning({ createdAt: oauthToken.createdAt });
      return row!.createdAt;
    },
    async findToken(tokenHash, now) {
      const [row] = await db
        .update(oauthToken)
        .set({ lastUsedAt: now })
        .where(eq(oauthToken.tokenHash, tokenHash))
        .returning({
          appId: oauthToken.appId,
          accountId: oauthToken.accountId,
          scopes: oauthToken.scopes,
        });
      return row ?? null;
    },
    async removeToken(tokenHash, appId) {
      await db
        .delete(oauthToken)
        .where(and(eq(oauthToken.tokenHash, tokenHash), eq(oauthToken.appId, appId)));
    },
    async authorized(accountId) {
      const rows = await db
        .select({
          id: oauthApp.id,
          name: oauthApp.name,
          website: oauthApp.website,
          scopes: oauthToken.scopes,
          createdAt: oauthToken.createdAt,
          lastUsedAt: oauthToken.lastUsedAt,
        })
        .from(oauthToken)
        .innerJoin(oauthApp, eq(oauthToken.appId, oauthApp.id))
        .where(eq(oauthToken.accountId, accountId))
        .orderBy(oauthToken.createdAt);
      // Una fila por aplicación, aunque haya entrado varias veces.
      const apps = new Map<string, (typeof rows)[number]>();
      for (const row of rows) {
        const seen = apps.get(row.id);
        apps.set(row.id, {
          ...row,
          scopes: [...new Set([...(seen?.scopes ?? []), ...row.scopes])],
          createdAt: seen?.createdAt ?? row.createdAt,
          lastUsedAt:
            [seen?.lastUsedAt, row.lastUsedAt]
              .filter((date) => date != null)
              .sort((a, b) => b.getTime() - a.getTime())[0] ?? null,
        });
      }
      return [...apps.values()];
    },
    async revoke(accountId, appId) {
      await db
        .delete(oauthCode)
        .where(and(eq(oauthCode.appId, appId), eq(oauthCode.accountId, accountId)));
      await db
        .delete(oauthToken)
        .where(and(eq(oauthToken.appId, appId), eq(oauthToken.accountId, accountId)));
    },
  };
}
