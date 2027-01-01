import { boolean, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const remoteAccount = pgTable('remote_account', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorUri: text('actor_uri').notNull().unique(),
  handle: text('handle').notNull(),
  displayName: text('display_name').notNull(),
  bioHtml: text('bio_html').notNull(),
  bot: boolean('bot').notNull().default(false),
  emojis: jsonb('emojis')
    .$type<{ shortcode: string; url: string }[]>()
    .notNull()
    .default([]),
  avatarUrl: text('avatar_url'),
  headerUrl: text('header_url'),
  fields: jsonb('fields')
    .$type<{ name: string; valueHtml: string }[]>()
    .notNull()
    .default([]),
  url: text('url').notNull(),
  inboxUri: text('inbox_uri').notNull(),
  sharedInboxUri: text('shared_inbox_uri'),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
});
