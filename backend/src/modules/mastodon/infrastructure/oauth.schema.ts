import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { localAccount } from '../../identity/infrastructure/identity.schema.ts';

const instant = (name: string) => timestamp(name, { withTimezone: true });

/** Aplicaciones registradas por la API compatible con Mastodon. */
export const oauthApp = pgTable('oauth_app', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  website: text('website'),
  clientId: text('client_id').notNull().unique(),
  /** Del secreto solo se guarda el hash. */
  clientSecretHash: text('client_secret_hash').notNull(),
  redirectUris: jsonb('redirect_uris').$type<string[]>().notNull(),
  scopes: jsonb('scopes').$type<string[]>().notNull(),
  createdAt: instant('created_at').notNull().defaultNow(),
});

const appId = () =>
  uuid('app_id')
    .notNull()
    .references(() => oauthApp.id, { onDelete: 'cascade' });

export const oauthCode = pgTable('oauth_code', {
  codeHash: text('code_hash').primaryKey(),
  appId: appId(),
  accountId: uuid('account_id')
    .notNull()
    .references(() => localAccount.id, { onDelete: 'cascade' }),
  scopes: jsonb('scopes').$type<string[]>().notNull(),
  redirectUri: text('redirect_uri').notNull(),
  codeChallenge: text('code_challenge'),
  expiresAt: instant('expires_at').notNull(),
});

export const oauthToken = pgTable(
  'oauth_token',
  {
    tokenHash: text('token_hash').primaryKey(),
    appId: appId(),
    accountId: uuid('account_id').references(() => localAccount.id, {
      onDelete: 'cascade',
    }),
    scopes: jsonb('scopes').$type<string[]>().notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
    lastUsedAt: instant('last_used_at'),
  },
  (table) => [index('oauth_token_app_idx').on(table.appId)],
);
