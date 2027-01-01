// Crea .env con secretos aleatorios, o añade los que le falten sin tocar lo demás.
// Con "--deploy <dominio>" crea deploy/.env para la instancia de producción.
import { randomBytes } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';

const [flag, domain] = process.argv.slice(2);
const deploy = flag === '--deploy';
if (flag && (!deploy || !/^[a-z0-9.-]+(:\d+)?$/.test(domain ?? ''))) {
  console.error('Uso: setup-env.mjs [--deploy <dominio>]');
  process.exit(2);
}

const folder = new URL(deploy ? '../deploy/' : '../', import.meta.url);
const name = deploy ? 'deploy/.env' : '.env';
const target = new URL('.env', folder);
const encryptionKey = randomBytes(32).toString('hex');
let content = (await readFile(new URL('.env.example', folder), 'utf8'))
  .replaceAll('cambia-esta-contrasena', randomBytes(24).toString('hex'))
  .replace(/genera-con-[a-z-]+/, encryptionKey);
if (deploy) content = content.replace('https://ejemplo.org', `https://${domain}`);

try {
  await writeFile(target, content, { flag: 'wx', mode: 0o600 });
  console.log(`${name} creado.`);
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  if (/^KEY_ENCRYPTION_KEY=/m.test(await readFile(target, 'utf8'))) {
    console.log(`${name} ya existe: no se modifica.`);
  } else {
    await appendFile(target, `\nKEY_ENCRYPTION_KEY=${encryptionKey}\n`);
    console.log(`Añadida KEY_ENCRYPTION_KEY a ${name}.`);
  }
}
