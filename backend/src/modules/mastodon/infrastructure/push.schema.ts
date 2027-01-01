import { boolean, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { PUSH_POLICIES, type PushType } from '../domain/push.ts';
import { oauthToken } from './oauth.schema.ts';

/** Suscripciones de aviso de las aplicaciones. */
export const appPushSubscription = pgTable('app_push_subscription', {
  tokenHash: text('token_hash')
    .primaryKey()
    .references(() => oauthToken.tokenHash, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  standard: boolean('standard').notNull().default(false),
  alerts: jsonb('alerts').$type<PushType[]>().notNull(),
  policy: text('policy', { enum: PUSH_POLICIES }).notNull().default('all'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
