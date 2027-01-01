import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** Hasta dónde se ha leído en cada cronología, para las aplicaciones. */
export const clientMarker = pgTable('client_marker', {
  timeline: text('timeline', { enum: ['home', 'notifications'] }).primaryKey(),
  lastReadId: text('last_read_id').notNull(),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
