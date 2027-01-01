import postgres from 'postgres';
import { runMigrations } from '../src/shared/db/migrate.ts';
import { testDatabaseUrl } from './test-database.ts';

/** Recrea la base de pruebas y aplica las migraciones desde cero. */
export default async function setup(): Promise<void> {
  const url = new URL(testDatabaseUrl());
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';

  const admin = postgres(url.href, { max: 1, onnotice: () => {} });
  try {
    await admin`drop database if exists ${admin(name)} with (force)`;
    await admin`create database ${admin(name)}`;
  } finally {
    await admin.end();
  }
  await runMigrations(testDatabaseUrl());
}
