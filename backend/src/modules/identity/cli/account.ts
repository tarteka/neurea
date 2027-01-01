/** Uso: account.ts create | password | disable-2fa. La contraseña nunca va en los argumentos. */
import { text } from 'node:stream/consumers';
import { DEFAULTS, normalizeName } from '../../instance/domain/settings.ts';
import { drizzleSettingsRepository } from '../../instance/infrastructure/drizzle-settings-repository.ts';
import { loadEnv } from '../../../config/env.ts';
import { createDatabase } from '../../../shared/db/client.ts';
import {
  AccountAlreadyExistsError,
  assertValidUsername,
  InvalidInputError,
} from '../domain/account.ts';
import { createIdentityServices } from '../infrastructure/identity-services.ts';
import { askPassword } from './ask-password.ts';
import { type Prompter, terminalPrompter } from './prompter.ts';

/** En el terminal pregunta; con la entrada redirigida, lee una línea por dato. */
async function createPrompter(): Promise<Prompter> {
  if (process.stdin.isTTY) return terminalPrompter(process.stdin, process.stdout);
  const lines = (await text(process.stdin)).split(/\r?\n/);
  return { ask: () => Promise.resolve(lines.shift() ?? ''), close: () => {} };
}

const command = process.argv[2];
if (command !== 'create' && command !== 'password' && command !== 'disable-2fa') {
  console.error('Uso: account.ts create | password | disable-2fa');
  process.exit(2);
}

/** Vacío deja el nombre que haya. Después se cambia en Configuración. */
async function askInstanceName(): Promise<string> {
  for (let attempts = process.stdin.isTTY ? 3 : 1; ; attempts -= 1) {
    const answer = await prompter.ask(`Nombre de la instancia [${DEFAULTS.name}]: `);
    try {
      return answer.trim() && normalizeName(answer);
    } catch (error) {
      if (!(error instanceof InvalidInputError) || attempts <= 1) throw error;
      console.error(error.message);
    }
  }
}

const env = loadEnv(process.env);
const { client, db } = createDatabase(env.DATABASE_URL);
const prompter = await createPrompter();
try {
  const { accounts, twoFactor } = createIdentityServices(db, env.KEY_ENCRYPTION_KEY);
  const username =
    command === 'create' ? (await prompter.ask('Nombre de usuario: ')).trim() : '';
  if (command === 'create') assertValidUsername(username);
  // Con la entrada redirigida no hay a quién volver a preguntar.
  const newPassword = () =>
    askPassword(prompter, process.stdin.isTTY ? 3 : 1, (message) =>
      console.error(message),
    );
  const password = command === 'disable-2fa' ? '' : await newPassword();
  if (command === 'create') {
    // Se pregunta antes de crear: un nombre no válido no deja nada a medias.
    const name = await askInstanceName();
    await accounts.create(username, password);
    if (name) await drizzleSettingsRepository(db).save({ name });
    console.log(`Cuenta @${username} creada.`);
  } else if (command === 'disable-2fa') {
    await twoFactor.reset();
    console.log('Verificación en dos pasos desactivada.');
  } else {
    await accounts.changePassword(password);
    console.log('Contraseña cambiada. Se han cerrado todas las sesiones.');
  }
} catch (error) {
  if (!(
    error instanceof InvalidInputError || error instanceof AccountAlreadyExistsError
  )) {
    throw error;
  }
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompter.close();
  await client.end({ timeout: 5 });
}
