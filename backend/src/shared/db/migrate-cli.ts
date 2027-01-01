import { loadEnv } from '../../config/env.ts';
import { runMigrations } from './migrate.ts';

await runMigrations(loadEnv(process.env).DATABASE_URL);
console.log('Migraciones aplicadas.');
