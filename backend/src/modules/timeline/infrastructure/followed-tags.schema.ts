import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const followedTag = pgTable('followed_tag', {
  tag: text('tag').primaryKey(),
  createdAt: createdAt(),
});

export const tagServer = pgTable('tag_server', {
  host: text('host').primaryKey(),
  createdAt: createdAt(),
});
