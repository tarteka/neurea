import {
  boolean,
  customType,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
});

/** Emoticonos propios de la instancia. */
export const customEmoji = pgTable('custom_emoji', {
  shortcode: text('shortcode').primaryKey(),
  image: bytea('image').notNull(),
  category: text('category').notNull().default(''),
  updatedAt: timestamp('updated_at', { precision: 3, withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Una sola fila: la clave es siempre 1. */
export const instanceSettings = pgTable('instance_settings', {
  id: integer('id').primaryKey().default(1),
  name: text('name').notNull(),
  description: text('description').notNull(),
  retentionDays: integer('retention_days').notNull().default(90),
  maxPostLength: integer('max_post_length').notNull().default(500),
  about: text('about').notNull().default(''),
  rules: jsonb('rules').$type<string[]>().notNull().default([]),
  contactEmail: text('contact_email').notNull().default(''),
  showModeration: boolean('show_moderation').notNull().default(false),
  hideBots: boolean('hide_bots').notNull().default(false),
  logo: bytea('logo'),
  logoUpdatedAt: timestamp('logo_updated_at', { precision: 3, withTimezone: true }),
});
