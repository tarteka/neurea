import type { Database } from '../../../shared/db/client.ts';
import type { InstanceOriginRepository } from '../domain/instance-origin.ts';
import { instance } from './instance.schema.ts';

export function drizzleInstanceOriginRepository(db: Database): InstanceOriginRepository {
  return {
    async pin(origin) {
      await db.insert(instance).values({ origin }).onConflictDoNothing();
      const [row] = await db.select({ origin: instance.origin }).from(instance);
      if (!row) throw new Error('No se pudo guardar el origen de la instancia.');
      return row.origin;
    },
  };
}
