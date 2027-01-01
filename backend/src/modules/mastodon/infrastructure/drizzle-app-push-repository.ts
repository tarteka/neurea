import { eq, getTableColumns } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { AppSubscriptionRepository } from '../domain/push.ts';
import { appPushSubscription as table } from './push.schema.ts';

export function drizzleAppPushRepository(db: Database): AppSubscriptionRepository {
  const { tokenHash, endpoint, p256dh, auth, standard, alerts, policy } =
    getTableColumns(table);
  const fields = { tokenHash, endpoint, p256dh, auth, standard, alerts, policy };
  return {
    async save(subscription) {
      await db.transaction(async (tx) => {
        // Si la aplicación vuelve a entrar, su dirección pasa al token nuevo.
        await tx.delete(table).where(eq(table.endpoint, subscription.endpoint));
        await tx
          .insert(table)
          .values(subscription)
          .onConflictDoUpdate({ target: table.tokenHash, set: subscription });
      });
    },
    async find(hash) {
      const [row] = await db.select(fields).from(table).where(eq(table.tokenHash, hash));
      return row ?? null;
    },
    async remove(hash) {
      await db.delete(table).where(eq(table.tokenHash, hash));
    },
    all: () => db.select(fields).from(table),
  };
}
