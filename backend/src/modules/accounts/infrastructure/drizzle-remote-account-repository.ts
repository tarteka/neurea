import { asc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { RemoteAccountRepository } from '../domain/remote-account.ts';
import { remoteAccount } from './accounts.schema.ts';

export function drizzleRemoteAccountRepository(db: Database): RemoteAccountRepository {
  const select = () => db.select().from(remoteAccount);
  return {
    async upsert(data) {
      const values = { ...data, fetchedAt: new Date() };
      const [row] = await db
        .insert(remoteAccount)
        .values(values)
        .onConflictDoUpdate({ target: remoteAccount.actorUri, set: values })
        .returning();
      if (!row) throw new Error('No se pudo guardar la cuenta.');
      return row;
    },
    async findById(id) {
      const [row] = await select().where(eq(remoteAccount.id, id));
      return row ?? null;
    },
    async findByActorUri(actorUri) {
      const [row] = await select().where(eq(remoteAccount.actorUri, actorUri));
      return row ?? null;
    },
    findByActorUris: async (uris) =>
      uris.length ? select().where(inArray(remoteAccount.actorUri, uris)) : [],
    findByIds: async (ids) =>
      ids.length ? select().where(inArray(remoteAccount.id, ids)) : [],
    async findByHandle(handle) {
      const [row] = await select()
        .where(sql`lower(${remoteAccount.handle}) = ${handle.toLowerCase()}`)
        .limit(1);
      return row ?? null;
    },
    search(text, limit) {
      // Los comodines que escriba quien busca son texto.
      const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
      return select()
        .where(
          or(
            ilike(remoteAccount.handle, pattern),
            ilike(remoteAccount.displayName, pattern),
          ),
        )
        .orderBy(asc(remoteAccount.handle))
        .limit(limit);
    },
    listActorUris: () =>
      db
        .select({ id: remoteAccount.id, actorUri: remoteAccount.actorUri })
        .from(remoteAccount),
    async listBotIds() {
      const rows = await db
        .select({ id: remoteAccount.id })
        .from(remoteAccount)
        .where(eq(remoteAccount.bot, true));
      return rows.map((row) => row.id);
    },
    async remove(actorUri) {
      await db.delete(remoteAccount).where(eq(remoteAccount.actorUri, actorUri));
    },
  };
}
