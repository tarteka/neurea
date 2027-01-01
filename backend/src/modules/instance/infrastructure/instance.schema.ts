import { customType, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
});

/** Una sola fila: la clave es siempre 1. */
export const instanceSettings = pgTable('instance_settings', {
  id: integer('id').primaryKey().default(1),
  name: text('name').notNull(),
  description: text('description').notNull(),
  retentionDays: integer('retention_days').notNull().default(90),
  logo: bytea('logo'),
  logoUpdatedAt: timestamp('logo_updated_at', { precision: 3, withTimezone: true }),
});
