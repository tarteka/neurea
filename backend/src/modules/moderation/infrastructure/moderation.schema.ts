import { boolean, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { FILTER_ACTIONS } from '../domain/filter.ts';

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

/** Por qué se modera un dominio, para publicarlo. */
export const domainReason = pgTable('domain_reason', {
  domain: text('domain').primaryKey(),
  reason: text('reason').notNull(),
});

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

/** Palabras y etiquetas que no se quieren ver. */
export const contentFilter = pgTable('content_filter', {
  id: uuid('id').primaryKey().defaultRandom(),
  phrase: text('phrase').notNull().unique(),
  action: text('action', { enum: FILTER_ACTIONS }).notNull().default('warn'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Conversaciones de las que no se quieren más avisos: la publicación de la que cuelgan. */
export const mutedThread = pgTable('muted_thread', {
  uri: text('uri').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
