// Uso: pnpm restore <archivo> [--database nombre] [--force]
// Para la aplicación antes de restaurar. --force sustituye una instancia existente.
import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { databaseArgument, inContainer, user } from './postgres.mjs';

const args = process.argv.slice(2);
const database = databaseArgument(args);
const force = args.includes('--force');
const [file] = args.filter((arg) => !arg.startsWith('--'));
if (!file) throw new Error('Indica el archivo de la copia.');
// pnpm cambia de carpeta; INIT_CWD es desde donde se invocó.
const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
await access(path);

const psql = (db, query) => inContainer(['psql', '-U', user, '-d', db, '-tAc', query]);
if (!(await psql('postgres', `select 1 from pg_database where datname='${database}'`))) {
  await inContainer(['createdb', '-U', user, database]);
}
const hasTable = await psql(database, "select to_regclass('public.local_account')");
if (hasTable && !force) {
  if ((await psql(database, 'select count(*) from local_account')) !== '0') {
    console.error(`"${database}" ya tiene una cuenta. Usa --force para sustituirla.`);
    process.exit(1);
  }
}

await inContainer(
  [
    'pg_restore',
    '-U',
    user,
    '-d',
    database,
    '--clean',
    '--if-exists',
    '--no-owner',
    '--single-transaction',
    '--exit-on-error',
  ],
  { input: createReadStream(path) },
);
console.log(`Restaurado en "${database}".`);
