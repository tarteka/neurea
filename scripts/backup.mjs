// Uso: pnpm backup [--database nombre]
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { databaseArgument, inContainer, root, user } from './postgres.mjs';

const database = databaseArgument(process.argv.slice(2));
const stamp = new Date().toISOString().replaceAll(/[:.]/g, '-');
const file = join(root, 'backups', `${database}-${stamp}.dump`);
await mkdir(join(root, 'backups'), { recursive: true });

try {
  await inContainer(['pg_dump', '-U', user, '-Fc', database], {
    output: createWriteStream(file, { mode: 0o600 }),
  });
} catch (error) {
  await rm(file, { force: true });
  throw error;
}
console.log(`Copia creada: ${file}`);
console.log('Guarda aparte KEY_ENCRYPTION_KEY y APP_ORIGIN: sin ellos no sirve.');
