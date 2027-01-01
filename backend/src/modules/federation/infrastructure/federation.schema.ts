import { jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { localAccount } from '../../identity/infrastructure/identity.schema.ts';

/** Claves de firma del actor. La privada se guarda cifrada. */
export const actorKey = pgTable(
  'actor_key',
  {
    accountId: uuid('account_id')
      .notNull()
      .references(() => localAccount.id, { onDelete: 'cascade' }),
    algorithm: text('algorithm').notNull(),
    publicKey: jsonb('public_key').notNull(),
    privateKey: text('private_key_encrypted').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.algorithm] })],
);
