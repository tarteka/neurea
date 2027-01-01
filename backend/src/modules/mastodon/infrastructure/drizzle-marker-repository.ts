import { sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { MarkerRepository } from '../domain/ports.ts';
import { clientMarker } from './marker.schema.ts';

export function drizzleMarkerRepository(db: Database): MarkerRepository {
  return {
    list: () => db.select().from(clientMarker),
    async save(timeline, lastReadId) {
      await db
        .insert(clientMarker)
        .values({ timeline, lastReadId })
        .onConflictDoUpdate({
          target: clientMarker.timeline,
          set: {
            lastReadId,
            version: sql`${clientMarker.version} + 1`,
            updatedAt: new Date(),
          },
        });
    },
  };
}
