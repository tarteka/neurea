import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

export function createDatabase(url: string) {
  const client = postgres(url, {
    max: 10,
    connect_timeout: 5,
    onnotice: () => {},
  });
  return { client, db: drizzle(client) };
}

export type Database = ReturnType<typeof createDatabase>['db'];
