import { asc, eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { BlockRepository } from '../domain/block.ts';
import { block } from './moderation.schema.ts';

export function drizzleBlockRepository(db: Database): BlockRepository {
  return {
    async add(values) {
      const [row] = await db
        .insert(block)
        .values(values)
        .onConflictDoUpdate({
          target: [block.kind, block.value],
          set: { label: values.label },
        })
        .returning();
      if (!row) throw new Error('No se pudo guardar el bloqueo.');
      return row;
    },
    async remove(id) {
      await db.delete(block).where(eq(block.id, id));
    },
    list: () => db.select().from(block).orderBy(asc(block.createdAt)),
  };
}
