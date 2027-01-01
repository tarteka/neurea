import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { ListRepository } from '../domain/list.ts';
import { accountList, accountListMember } from './relationships.schema.ts';

export function drizzleListRepository(db: Database): ListRepository {
  const fields = { id: accountList.id, title: accountList.title };
  return {
    all: () => db.select(fields).from(accountList).orderBy(asc(accountList.createdAt)),
    async find(id) {
      const [row] = await db
        .select(fields)
        .from(accountList)
        .where(eq(accountList.id, id));
      return row ?? null;
    },
    async create(title) {
      const [row] = await db.insert(accountList).values({ title }).returning(fields);
      if (!row) throw new Error('No se pudo crear la lista.');
      return row;
    },
    async remove(id) {
      await db.delete(accountList).where(eq(accountList.id, id));
    },
    async rename(id, title) {
      await db.update(accountList).set({ title }).where(eq(accountList.id, id));
    },
    async memberIds(id) {
      const rows = await db
        .select({ accountId: accountListMember.accountId })
        .from(accountListMember)
        .where(eq(accountListMember.listId, id));
      return rows.map((row) => row.accountId);
    },
    async addMember(listId, accountId) {
      await db
        .insert(accountListMember)
        .values({ listId, accountId })
        .onConflictDoNothing();
    },
    async removeMember(listId, accountId) {
      await db
        .delete(accountListMember)
        .where(
          and(
            eq(accountListMember.listId, listId),
            eq(accountListMember.accountId, accountId),
          ),
        );
    },
  };
}
