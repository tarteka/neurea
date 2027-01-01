import { sql } from 'drizzle-orm';
import { pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { remoteAccount } from '../../accounts/infrastructure/accounts.schema.ts';
import { post, remotePost } from '../../posts/infrastructure/posts.schema.ts';

export const notification = pgTable(
  'notification',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    kind: text('kind', { enum: ['follow', 'favourite', 'boost', 'mention'] }).notNull(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => remoteAccount.id, { onDelete: 'cascade' }),
    postId: uuid('post_id').references(() => post.id, { onDelete: 'cascade' }),
    remotePostId: uuid('remote_post_id').references(() => remotePost.id, {
      onDelete: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (table) => [
    unique('notification_once')
      .on(table.kind, table.accountId, table.postId, table.remotePostId)
      .nullsNotDistinct(),
  ],
);
