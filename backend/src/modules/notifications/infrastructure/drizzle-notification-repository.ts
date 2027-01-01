import { and, count, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import type { NotificationRepository } from '../domain/notification.ts';
import { notification } from './notifications.schema.ts';

export function drizzleNotificationRepository(db: Database): NotificationRepository {
  return {
    async add(data) {
      const rows = await db
        .insert(notification)
        .values(data)
        .onConflictDoNothing()
        .returning({ id: notification.id });
      return rows.length === 1;
    },
    async remove({ kind, accountId, postId }) {
      await db
        .delete(notification)
        .where(
          and(
            eq(notification.kind, kind),
            eq(notification.accountId, accountId),
            postId ? eq(notification.postId, postId) : isNull(notification.postId),
          ),
        );
    },
    list(limit, after) {
      return db
        .select()
        .from(notification)
        .where(
          and(
            isNull(notification.dismissedAt),
            after
              ? sql`(${notification.createdAt}, ${notification.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`
              : undefined,
          ),
        )
        .orderBy(desc(notification.createdAt), desc(notification.id))
        .limit(limit);
    },
    async unreadCount() {
      const [row] = await db
        .select({ value: count() })
        .from(notification)
        .where(and(isNull(notification.readAt), isNull(notification.dismissedAt)));
      return row?.value ?? 0;
    },
    async countByPost(ids) {
      if (!ids.length) return [];
      const rows = await db
        .select({
          postId: notification.postId,
          kind: notification.kind,
          total: count(),
        })
        .from(notification)
        .where(inArray(notification.postId, ids))
        .groupBy(notification.postId, notification.kind);
      return rows.flatMap((row) => (row.postId ? [{ ...row, postId: row.postId }] : []));
    },
    async markAllRead() {
      await db
        .update(notification)
        .set({ readAt: new Date() })
        .where(isNull(notification.readAt));
    },
    async markReadUntil(date) {
      await db
        .update(notification)
        .set({ readAt: new Date() })
        .where(and(isNull(notification.readAt), lte(notification.createdAt, date)));
    },
    async find(id) {
      const [row] = await db.select().from(notification).where(eq(notification.id, id));
      return row ?? null;
    },
    async dismiss(id) {
      await db
        .update(notification)
        .set({ dismissedAt: new Date(), readAt: new Date() })
        .where(eq(notification.id, id));
    },
    async dismissAll() {
      await db
        .update(notification)
        .set({ dismissedAt: new Date(), readAt: new Date() })
        .where(isNull(notification.dismissedAt));
    },
    async accountIds() {
      const rows = await db
        .selectDistinct({ id: notification.accountId })
        .from(notification);
      return rows.map((row) => row.id);
    },
    async removeByAccounts(ids) {
      if (!ids.length) return;
      await db.delete(notification).where(inArray(notification.accountId, ids));
    },
  };
}
