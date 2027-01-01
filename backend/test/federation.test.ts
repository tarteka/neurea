import {
  createExponentialBackoffPolicy,
  generateCryptoKeyPair,
  signRequest,
} from '@fedify/fedify';
import {
  Accept,
  Create,
  Delete,
  Emoji,
  Follow,
  Image,
  Mention,
  Note,
  Undo,
  Update,
} from '@fedify/vocab';
import { PostgresKvStore, PostgresMessageQueue } from '@fedify/postgres';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { drizzleFollowerRepository } from '../src/modules/relationships/infrastructure/drizzle-follower-repository.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { freePort, startFakeRemote, until } from './fake-remote.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const PASSWORD = 'una-contraseña-de-prueba';
const AS = 'application/activity+json';

const { client, db } = createDatabase(testDatabaseUrl());
const followers = drizzleFollowerRepository(db);
let remote: Awaited<ReturnType<typeof startFakeRemote>>;
beforeAll(async () => {
  remote = await startFakeRemote();
});
afterAll(async () => {
  await remote.close();
  await client.end();
});

let port: number;
let origin: string;
let stop: (() => Promise<void>) | undefined;

/** Arranca la instancia con la cola y el KV reales en PostgreSQL. */
async function start({ worker = true, ssrfProtection = false } = {}) {
  const fedifyClient = postgres(testDatabaseUrl(), { onnotice: () => {} });
  const api = createTestApi(db, {
    origin,
    kv: new PostgresKvStore(fedifyClient),
    queue: new PostgresMessageQueue(fedifyClient, {
      pollInterval: { milliseconds: 100 },
    }),
    allowPrivateAddress: !ssrfProtection,
    outboxRetryPolicy: createExponentialBackoffPolicy({
      initialDelay: { milliseconds: 100 },
      maxAttempts: 5,
    }),
  });
  const app = await createApp({
    production: false,
    appOrigin: origin,
    checkReadiness: () => Promise.resolve(),
    apiRoutes: api.routes,
    federationRoutes: api.federationRoutes,
  });
  await app.listen({ port, host: '127.0.0.1' });
  const controller = new AbortController();
  const running = worker
    ? api.federation.startQueue(undefined, { signal: controller.signal })
    : Promise.resolve();
  stop = async () => {
    stop = undefined;
    controller.abort();
    await app.close();
    await running;
    await fedifyClient.end({ timeout: 2 });
  };
  return { app, api };
}

beforeEach(async () => {
  await db.execute(
    sql`truncate local_account, follower, remote_account, block, relay cascade`,
  );
  await db.execute(sql`drop table if exists fedify_kv_v2, fedify_message_v2`);
  port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  remote.received.length = 0;
  remote.state.requests = 0;
  remote.state.failInbox = 0;
});
afterEach(async () => {
  await stop?.();
});

async function setup(options?: Parameters<typeof start>[0]) {
  const instance = await start(options);
  await instance.api.identity.accounts.create('ana', PASSWORD);
  const { id } = (await instance.api.identity.profile.find())!;
  const actorId = new URL(`${origin}/users/${id}`);
  const login = await instance.app.inject({
    method: 'POST',
    url: '/api/session',
    headers: { origin },
    payload: { username: 'ana', password: PASSWORD },
  });
  const cookie = String(login.headers['set-cookie']).split(';')[0]!;
  return { ...instance, id, actorId, cookie };
}

type Instance = Awaited<ReturnType<typeof setup>>;

async function publish(instance: Instance, content: string): Promise<string> {
  const response = await instance.app.inject({
    method: 'POST',
    url: '/api/posts',
    headers: { origin, cookie: instance.cookie },
    payload: { content },
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ id: string }>().id;
}

const target = (instance: Instance) => ({
  actorId: instance.actorId,
  inbox: new URL(`${origin}/inbox`),
});
const follow = (instance: Instance) =>
  new Follow({
    id: new URL(`${remote.origin}/follows/1`),
    actor: remote.actorUri,
    object: instance.actorId,
  });
const receivedOf = <T>(type: new (...args: never[]) => T) =>
  remote.received.filter((activity) => activity instanceof type);

async function followInstance(instance: Instance) {
  await remote.send(target(instance), follow(instance));
  await until(() => receivedOf(Accept).length === 1);
}

const getJson = async (path: string, accept = AS) => {
  const response = await fetch(origin + path, { headers: { accept } });
  return { status: response.status, body: (await response.json()) as never };
};

describe('descubrimiento y lectura', () => {
  it('resuelve la cuenta por WebFinger y publica el actor', async () => {
    const instance = await setup();
    await instance.api.identity.profile.update(instance.id, {
      displayName: 'Ana <3',
      bio: '<img src=x onerror=alert(1)>',
    });
    const finger = await getJson(
      `/.well-known/webfinger?resource=acct:ana@127.0.0.1:${port}`,
      'application/jrd+json',
    );
    expect(finger.body).toMatchObject({
      links: expect.arrayContaining([
        expect.objectContaining({ rel: 'self', href: instance.actorId.href }),
      ]) as unknown,
    });
    const actor = await getJson(instance.actorId.pathname);
    expect(actor.body).toMatchObject({
      type: 'Person',
      preferredUsername: 'ana',
      name: 'Ana <3',
      summary: '<p>&lt;img src=x onerror=alert(1)&gt;</p>',
      inbox: `${instance.actorId.href}/inbox`,
      publicKey: { publicKeyPem: expect.stringContaining('BEGIN PUBLIC KEY') as unknown },
    });
    expect(JSON.stringify(actor.body)).not.toContain('PRIVATE');

    const nodeInfo = await getJson('/nodeinfo/2.1', 'application/json');
    expect(nodeInfo.body).toMatchObject({
      openRegistrations: false,
      usage: { users: { total: 1 } },
    });
  });

  it('sirve publicaciones, outbox y Tombstone', async () => {
    const instance = await setup();
    const id = await publish(instance, 'hola\n<b>');
    const path = `${instance.actorId.pathname}/posts/${id}`;

    expect((await getJson(path)).body).toMatchObject({
      type: 'Note',
      content: '<p>hola<br>&lt;b&gt;</p>',
      to: 'as:Public',
    });
    const outbox = await getJson(`${instance.actorId.pathname}/outbox?cursor=`);
    expect(JSON.stringify(outbox.body)).toContain('"Create"');

    const browser = await fetch(origin + path, {
      headers: { accept: 'text/html' },
      redirect: 'manual',
    });
    expect(browser.headers.get('location')).toBe(`${origin}/publicaciones/${id}`);

    await instance.app.inject({
      method: 'DELETE',
      url: `/api/posts/${id}`,
      headers: { origin, cookie: instance.cookie },
    });
    const gone = await getJson(path);
    expect(gone.status).toBe(410);
    expect(gone.body).toMatchObject({ type: 'Tombstone' });
  });

  it('federa el aviso de contenido y la marca de sensible', async () => {
    const instance = await setup();
    const headers = { origin, cookie: instance.cookie };
    const created = await instance.app.inject({
      method: 'POST',
      url: '/api/posts',
      headers,
      payload: { content: 'el final', contentWarning: '  destripe\n del final ' },
    });
    expect(created.json()).toMatchObject({
      contentWarning: 'destripe del final',
      sensitive: true,
    });
    const { id } = created.json<{ id: string }>();
    const path = `${instance.actorId.pathname}/posts/${id}`;
    expect((await getJson(path)).body).toMatchObject({
      summary: 'destripe del final',
      sensitive: true,
    });

    const edit = (payload: object) =>
      instance.app.inject({ method: 'PATCH', url: `/api/posts/${id}`, headers, payload });
    // Sin indicarlo, el aviso se conserva.
    expect((await edit({ content: 'otro' })).json()).toMatchObject({
      contentWarning: 'destripe del final',
    });
    await edit({ content: 'otro', contentWarning: null, sensitive: false });
    const plain = (await getJson(path)).body;
    expect(plain).not.toHaveProperty('summary');
    expect(plain).toMatchObject({ sensitive: false });
    expect(
      (await edit({ content: 'x', contentWarning: 'a'.repeat(201) })).statusCode,
    ).toBe(400);
  });

  it('conserva las claves entre reinicios y las guarda cifradas', async () => {
    const instance = await setup();
    const first = await getJson(instance.actorId.pathname);
    await stop!();
    await start();
    expect((await getJson(instance.actorId.pathname)).body).toEqual(first.body);

    const rows = await db.execute(sql`select private_key_encrypted as k from actor_key`);
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(String(row['k'])).not.toContain('"d"');

    const wrong = createTestApi(db, { keyEncryptionKey: 'cd'.repeat(32) });
    await expect(wrong.verifyKeys()).rejects.toThrow('KEY_ENCRYPTION_KEY');
  });
});

describe('entrega', () => {
  it('acepta un Follow una sola vez aunque llegue repetido', async () => {
    const instance = await setup();
    await followInstance(instance);
    await remote.send(target(instance), follow(instance));
    // Margen para que un duplicado mal tratado llegase a responderse.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await followers.count()).toBe(1);
    expect(receivedOf(Accept)).toHaveLength(1);
  });

  it('envía a los seguidores las altas, bajas y cambios de perfil', async () => {
    const instance = await setup();
    await followInstance(instance);

    const id = await publish(instance, 'para bob');
    await until(() => receivedOf(Create).length === 1);
    const note = await (receivedOf(Create)[0] as Create).getObject();
    expect(note).toBeInstanceOf(Note);
    expect(String((note as Note).content)).toBe('<p>para bob</p>');

    await instance.api.identity.profile.update(instance.id, { bio: 'nueva' });
    await until(() => receivedOf(Update).length === 1);

    await instance.app.inject({
      method: 'DELETE',
      url: `/api/posts/${id}`,
      headers: { origin, cookie: instance.cookie },
    });
    await until(() => receivedOf(Delete).length === 1);
  });

  it('reintenta cuando el destino falla', async () => {
    const instance = await setup();
    await followInstance(instance);
    remote.state.failInbox = 2;
    await publish(instance, 'reintento');
    await until(() => receivedOf(Create).length === 1);
    expect(remote.state.failInbox).toBe(0);
  });

  it('no pierde los envíos pendientes al reiniciar', async () => {
    const instance = await setup();
    await followInstance(instance);
    await stop!();

    const offline = await start({ worker: false });
    await offline.api.identity.accounts.changePassword(PASSWORD);
    const login = await offline.app.inject({
      method: 'POST',
      url: '/api/session',
      headers: { origin },
      payload: { username: 'ana', password: PASSWORD },
    });
    const cookie = String(login.headers['set-cookie']).split(';')[0]!;
    await publish({ ...instance, ...offline, cookie }, 'pendiente');
    const queued = await db.execute(
      sql`select count(*)::int as n from fedify_message_v2`,
    );
    expect(queued[0]!['n']).toBeGreaterThan(0);
    expect(receivedOf(Create)).toHaveLength(0);
    await stop!();

    await start();
    await until(() => receivedOf(Create).length === 1);
  });

  it('deja de seguir con Undo', async () => {
    const instance = await setup();
    await followInstance(instance);
    await remote.send(
      target(instance),
      new Undo({
        id: new URL(`${remote.origin}/undos/1`),
        actor: remote.actorUri,
        object: follow(instance),
      }),
    );
    await until(async () => (await followers.count()) === 0);
  });
});

describe('seguridad del inbox', () => {
  async function body(instance: Instance) {
    return JSON.stringify(await follow(instance).toJsonLd());
  }
  const post = (payload: string) =>
    fetch(`${origin}/inbox`, {
      method: 'POST',
      headers: { 'content-type': AS },
      body: payload,
    });

  it('rechaza actividades sin firma o firmadas con otra clave', async () => {
    const instance = await setup();
    expect((await post(await body(instance))).status).toBe(401);

    const forged = await generateCryptoKeyPair('RSASSA-PKCS1-v1_5');
    const signed = await signRequest(
      new Request(`${origin}/inbox`, {
        method: 'POST',
        headers: { 'content-type': AS },
        body: await body(instance),
      }),
      forged.privateKey,
      new URL(`${remote.actorUri.href}#main-key`),
    );
    expect((await fetch(signed)).status).toBe(401);
    expect(await followers.count()).toBe(0);
  });

  it('no acepta que un actor hable en nombre de otro', async () => {
    const instance = await setup();
    await remote
      .send(
        target(instance),
        new Follow({
          id: new URL(`${remote.origin}/follows/2`),
          actor: new URL(`${remote.origin}/users/mallory`),
          object: instance.actorId,
        }),
      )
      .catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await followers.count()).toBe(0);
  });

  it('no consulta direcciones privadas (SSRF)', async () => {
    const instance = await setup({ ssrfProtection: true });
    await expect(remote.send(target(instance), follow(instance))).rejects.toThrow();
    // Solo existe la petición de bob hacia nosotros: nada de vuelta.
    expect(remote.state.requests).toBe(0);
    expect(await followers.count()).toBe(0);
  });

  it('no entrega a direcciones privadas aunque estén guardadas', async () => {
    const instance = await setup({ ssrfProtection: true });
    await followers.save({
      actorUri: remote.actorUri.href,
      inboxUri: `${remote.origin}/inbox`,
      sharedInboxUri: null,
      followUri: null,
      state: 'accepted',
    });
    await publish(instance, 'no debe salir');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(remote.state.requests).toBe(0);
  });

  it('limita el tamaño del cuerpo', async () => {
    await setup();
    expect((await post('a'.repeat(256 * 1024 + 1))).status).toBe(413);
    const chunked = await fetch(`${origin}/inbox`, {
      method: 'POST',
      headers: { 'content-type': AS },
      body: new Blob(['{}']).stream(),
      duplex: 'half',
    });
    expect(chunked.status).toBe(411);
  });
});

describe('emoticonos de otros servidores', () => {
  it('se ven como imagen en lo recibido', async () => {
    const instance = await setup();
    await remote.send(
      target(instance),
      new Create({
        id: new URL(`${remote.origin}/creates/emoji`),
        actor: remote.actorUri,
        object: new Note({
          id: new URL(`${remote.origin}/notes/emoji`),
          attribution: remote.actorUri,
          content: '<p>hola :blob:</p>',
          to: instance.actorId,
          // Sin seguirla, solo interesa lo que nos menciona.
          tags: [
            new Mention({ href: instance.actorId, name: '@ana' }),
            new Emoji({
              id: new URL(`${remote.origin}/emojis/blob`),
              name: ':blob:',
              icon: new Image({ url: new URL(`${remote.origin}/blob.png`) }),
            }),
          ],
        }),
      }),
    );
    let html = '';
    await until(async () => {
      const rows = await db.execute(sql`select content_html from remote_post`);
      html = (rows[0]?.['content_html'] as string | undefined) ?? '';
      return html !== '';
    });
    expect(html).toContain(`src="${remote.origin}/blob.png"`);
  });
});
