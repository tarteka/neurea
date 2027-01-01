import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** Fila única con los datos permanentes de la instancia. */
export const instance = pgTable(
  'instance',
  {
    id: integer('id').primaryKey().default(1),
    origin: text('origin').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('instance_single_row', sql`${table.id} = 1`)],
);
