import { sql } from 'drizzle-orm';
import type { ProfileField } from '../domain/account.ts';
import {
  boolean,
  check,
  customType,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const instant = (name: string) => timestamp(name, { withTimezone: true });

/** La única cuenta local. Su id no cambia nunca. */
export const localAccount = pgTable(
  'local_account',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Única y siempre true: la base de datos no admite una segunda cuenta.
    singleton: boolean('singleton').notNull().default(true).unique(),
    username: text('username').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull().default(''),
    bio: text('bio').notNull().default(''),
    manuallyApprovesFollowers: boolean('manually_approves_followers')
      .notNull()
      .default(false),
    fields: jsonb('fields').$type<ProfileField[]>().notNull().default([]),
    createdAt: instant('created_at').notNull().defaultNow(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (table) => [check('local_account_singleton', sql`${table.singleton}`)],
);

export const session = pgTable(
  'session',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => localAccount.id, { onDelete: 'cascade' }),
    createdAt: instant('created_at').notNull().defaultNow(),
    expiresAt: instant('expires_at').notNull(),
  },
  (table) => [index('session_expires_at_idx').on(table.expiresAt)],
);

export const avatar = pgTable('avatar', {
  accountId: uuid('account_id')
    .primaryKey()
    .references(() => localAccount.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),
  data: bytea('data').notNull(),
  updatedAt: instant('updated_at').notNull().defaultNow(),
});

export const header = pgTable('header', {
  accountId: uuid('account_id')
    .primaryKey()
    .references(() => localAccount.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),
  data: bytea('data').notNull(),
  updatedAt: instant('updated_at').notNull().defaultNow(),
});
