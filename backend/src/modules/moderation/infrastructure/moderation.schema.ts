import { boolean, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export const block = pgTable(
  'block',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: ['account', 'domain'] }).notNull(),
    value: text('value').notNull(),
    label: text('label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('block_kind_value').on(table.kind, table.value)],
);

export const restriction = pgTable(
  'restriction',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: ['account', 'domain'] }).notNull(),
    value: text('value').notNull(),
    label: text('label').notNull(),
    silenced: boolean('silenced').notNull().default(false),
    sensitive: boolean('sensitive').notNull().default(false),
    rejectMedia: boolean('reject_media').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('restriction_kind_value').on(table.kind, table.value)],
);
