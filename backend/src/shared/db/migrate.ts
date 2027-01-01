import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDatabase } from './client.ts';

// Válido tanto desde src/shared/db como desde dist/shared/db.
const migrationsFolder = fileURLToPath(new URL('../../../drizzle', import.meta.url));

export async function runMigrations(databaseUrl: string): Promise<void> {
  const { client, db } = createDatabase(databaseUrl);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await client.end({ timeout: 5 });
  }
}
