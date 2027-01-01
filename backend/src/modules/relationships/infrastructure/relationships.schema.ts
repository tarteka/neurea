import { pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { remoteAccount } from '../../accounts/infrastructure/accounts.schema.ts';

export const follower = pgTable('follower', {
  actorUri: text('actor_uri').primaryKey(),
  inboxUri: text('inbox_uri').notNull(),
  sharedInboxUri: text('shared_inbox_uri'),
  followUri: text('follow_uri'),
  state: text('state', { enum: ['pending', 'accepted'] })
    .notNull()
    .default('accepted'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const following = pgTable('following', {
  accountId: uuid('account_id')
    .primaryKey()
    .references(() => remoteAccount.id, { onDelete: 'cascade' }),
  followUri: text('follow_uri').notNull().unique(),
  state: text('state', { enum: ['pending', 'accepted'] })
    .notNull()
    .default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const accountList = pgTable('account_list', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const accountListMember = pgTable(
  'account_list_member',
  {
    listId: uuid('list_id')
      .notNull()
      .references(() => accountList.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => remoteAccount.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.listId, table.accountId] })],
);
