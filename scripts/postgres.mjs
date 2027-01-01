// Utilidades comunes: ejecutan las herramientas de PostgreSQL del contenedor.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
// Para la instancia desplegada: COMPOSE_FILE=deploy/compose.yaml y
// COMPOSE_ENV_FILES=deploy/.env (las mismas variables que entiende Docker Compose).
process.loadEnvFile(resolve(root, process.env.COMPOSE_ENV_FILES ?? '.env'));
export const user = process.env.POSTGRES_USER;

/** `--database nombre` o la base de la aplicación. */
export function databaseArgument(args) {
  const index = args.indexOf('--database');
  const name = index === -1 ? process.env.POSTGRES_DB : args.splice(index, 2)[1];
  if (!/^[a-z0-9_]+$/.test(name ?? '')) throw new Error('Nombre de base no válido.');
  return name;
}

export function inContainer(command, { input, output } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['compose', 'exec', '-T', 'postgres', ...command], {
      cwd: root,
      stdio: [input ? 'pipe' : 'ignore', 'pipe', 'inherit'],
    });
    let text = '';
    if (output) child.stdout.pipe(output);
    else child.stdout.on('data', (chunk) => (text += chunk));
    if (input) input.pipe(child.stdin);
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`${command[0]} terminó con código ${code}.`));
      else if (output) output.end(() => resolve(''));
      else resolve(text.trim());
    });
  });
}
