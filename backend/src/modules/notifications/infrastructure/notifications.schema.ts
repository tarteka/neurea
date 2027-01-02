import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { session } from '../../identity/infrastructure/identity.schema.ts';
import type { PushTexts } from '../domain/push.ts';
import { remoteAccount } from '../../accounts/infrastructure/accounts.schema.ts';
import { post, remotePost } from '../../posts/infrastructure/posts.schema.ts';

export const notification = pgTable(
  'notification',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    kind: text('kind', {
      enum: ['follow', 'favourite', 'boost', 'mention', 'quote'],
    }).notNull(),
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
    /** Descartado desde una aplicación. */
    dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
  },
  (table) => [
    unique('notification_once')
      .on(table.kind, table.accountId, table.postId, table.remotePostId)
      .nullsNotDistinct(),
  ],
);

/** Navegadores que reciben avisos. */
export const pushSubscription = pgTable('push_subscription', {
  endpoint: text('endpoint').primaryKey(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  texts: jsonb('texts').$type<PushTexts>().notNull(),
  sessionHash: text('session_hash')
    .notNull()
    .references(() => session.tokenHash, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** El par VAPID de la instancia. La privada, cifrada con KEY_ENCRYPTION_KEY. */
export const pushKey = pgTable(
  'push_key',
  {
    singleton: boolean('singleton').primaryKey().default(true),
    publicKey: text('public_key').notNull(),
    privateKey: text('private_key').notNull(),
  },
  (table) => [check('push_key_singleton', sql`${table.singleton}`)],
);
