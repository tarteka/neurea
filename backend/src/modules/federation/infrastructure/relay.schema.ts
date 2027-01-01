import { sql } from 'drizzle-orm';
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const relay = pgTable('relay', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuidv7()`),
  inboxUri: text('inbox_uri').notNull().unique(),
  followUri: text('follow_uri').notNull().unique(),
  state: text('state', { enum: ['pending', 'accepted', 'rejected'] })
    .notNull()
    .default('pending'),
  actorUri: text('actor_uri'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
