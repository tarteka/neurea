import { count, eq, getTableColumns, gt } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import { session } from '../../identity/infrastructure/identity.schema.ts';
import type { PushSubscriptionRepository } from '../domain/push.ts';
import { pushSubscription } from './notifications.schema.ts';

export function drizzlePushRepository(db: Database): PushSubscriptionRepository {
  return {
    async save(subscription, sessionKey) {
      const values = { ...subscription, sessionHash: sessionKey };
      await db
        .insert(pushSubscription)
        .values(values)
        .onConflictDoUpdate({ target: pushSubscription.endpoint, set: values });
    },
    async remove(endpoint) {
      await db.delete(pushSubscription).where(eq(pushSubscription.endpoint, endpoint));
    },
    active(now) {
      const { endpoint, p256dh, auth, texts } = getTableColumns(pushSubscription);
      return db
        .select({ endpoint, p256dh, auth, texts })
        .from(pushSubscription)
        .innerJoin(session, eq(session.tokenHash, pushSubscription.sessionHash))
        .where(gt(session.expiresAt, now));
    },
    async count() {
      const [row] = await db.select({ value: count() }).from(pushSubscription);
      return row?.value ?? 0;
    },
  };
}
