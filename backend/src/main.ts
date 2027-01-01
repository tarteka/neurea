import { PostgresKvStore, PostgresMessageQueue } from '@fedify/postgres';
import { getLogger } from '@logtape/logtape';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { createApi } from './api.ts';
import { createApp } from './app.ts';
import { loadEnv } from './config/env.ts';
import { ensureInstanceOrigin } from './modules/federation/application/ensure-instance-origin.ts';
import { InstanceOriginMismatchError } from './modules/federation/domain/instance-origin.ts';
import { drizzleInstanceOriginRepository } from './modules/federation/infrastructure/drizzle-instance-origin-repository.ts';
import { createDatabase } from './shared/db/client.ts';
import { configureLogging } from './shared/logger.ts';

const env = loadEnv(process.env);
await configureLogging(env.LOG_LEVEL);
const logger = getLogger(['neurea', 'main']);
const production = env.NODE_ENV === 'production';
const { client, db } = createDatabase(env.DATABASE_URL);

try {
  await ensureInstanceOrigin(drizzleInstanceOriginRepository(db), env.APP_ORIGIN);
} catch (error) {
  // En desarrollo cambiar de origen (p. ej. otro puerto) solo merece un aviso.
  if (!production && error instanceof InstanceOriginMismatchError) {
    logger.warn(error.message);
  } else {
    await client.end({ timeout: 5 });
    throw error;
  }
}

// Conexiones propias: la cola mantiene una a la escucha (LISTEN/NOTIFY).
const fedifyClient = postgres(env.DATABASE_URL, {
  max: 10,
  connect_timeout: 5,
  connection: { lock_timeout: 5000 },
  onnotice: () => {},
});
const api = createApi({
  db,
  origin: env.APP_ORIGIN,
  kv: new PostgresKvStore(fedifyClient),
  queue: new PostgresMessageQueue(fedifyClient),
  keyEncryptionKey: env.KEY_ENCRYPTION_KEY,
  sourceUrl: env.SOURCE_URL,
});

const app = await createApp({
  production,
  appOrigin: env.APP_ORIGIN,
  trustProxy: env.TRUSTED_PROXY,
  checkReadiness: () => db.execute(sql`select 1`),
  apiRoutes: api.routes,
  clientRoutes: api.clientRoutes,
  federationRoutes: api.federationRoutes,
});

// Si la clave de cifrado no es la original, mejor fallar al arrancar.
await api.verifyKeys();

const queueController = new AbortController();
const queueStopped = api.federation
  .startQueue(undefined, { signal: queueController.signal })
  .catch((error: unknown) => {
    logger.fatal('La cola de federación se ha detenido: {error}', { error });
    process.exit(1);
  });

// Las etiquetas seguidas se consultan de fondo; sin servidores no se pide nada.
setInterval(() => {
  api.refreshFollowedTags().catch((error: unknown) => {
    logger.error('No se pudieron consultar las etiquetas: {error}', { error });
  });
}, 10 * 60_000).unref();

// Los resultados de las encuestas propias, como mucho una vez por minuto.
setInterval(() => {
  api.publishPollResults().catch((error: unknown) => {
    logger.error('No se pudieron enviar los resultados: {error}', { error });
  });
}, 60_000).unref();

// Limpieza de lo remoto antiguo: al arrancar y una vez al día.
function prune() {
  api.pruneRemotePosts().then(
    (count) => {
      if (count)
        logger.info('Borradas {count} publicaciones remotas antiguas', { count });
    },
    (error: unknown) => {
      logger.error('No se pudo limpiar lo antiguo: {error}', { error });
    },
  );
}
prune();
setInterval(prune, 24 * 60 * 60_000).unref();

const address = await app.listen({ host: env.HOST, port: env.PORT });
logger.info('Escuchando en {address}', { address });

function shutdown(signal: string) {
  logger.info('{signal}: cerrando', { signal });
  // Red de seguridad si alguna conexión no termina.
  setTimeout(() => process.exit(1), 10_000).unref();
  queueController.abort();
  void app
    .close()
    .then(() => queueStopped)
    .then(() => fedifyClient.end({ timeout: 5 }))
    .then(() => client.end({ timeout: 5 }))
    .then(() => process.exit(0));
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
