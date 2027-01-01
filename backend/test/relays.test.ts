import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import { Create, Follow, Undo } from '@fedify/vocab';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { freePort, startFakeRemote, until } from './fake-remote.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const PASSWORD = 'una-contraseña-de-prueba';

const { client, db } = createDatabase(testDatabaseUrl());
type Remote = Awaited<ReturnType<typeof startFakeRemote>>;
/** El relay. */
let relay: Remote;
/** Una instancia a cuyo bob no seguimos. */
let other: Remote;
beforeAll(async () => {
  relay = await startFakeRemote();
  other = await startFakeRemote();
});
afterAll(async () => {
  await relay.close();
  await other.close();
  await client.end();
});

let stop: () => Promise<void>;
beforeEach(async () => {
  await db.execute(
    sql`truncate local_account, follower, remote_account, block, restriction, relay cascade`,
  );
  for (const server of [relay, other]) {
    server.received.length = 0;
    server.state.subscribers.length = 0;
  }
});
afterEach(async () => {
  await stop();
});

interface Relays {
  items: { id: string; inboxUrl: string; state: string }[];
}
interface Timeline {
  items: { kind: string; contentHtml?: string; content?: string }[];
}

async function setup() {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const api = createTestApi(db, {
    origin,
    kv: new MemoryKvStore(),
    queue: new InProcessMessageQueue({ pollInterval: { milliseconds: 50 } }),
    allowPrivateAddress: true,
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
  const running = api.federation.startQueue(undefined, { signal: controller.signal });
  stop = async () => {
    controller.abort();
    await app.close();
    await running;
  };
  await api.identity.accounts.create('ana', PASSWORD);
  const { id } = (await api.identity.profile.find())!;
  const login = await app.inject({
    method: 'POST',
    url: '/api/session',
    headers: { origin },
    payload: { username: 'ana', password: PASSWORD },
  });
  const cookie = String(login.headers['set-cookie']).split(';')[0]!;
  const me = {
    actorId: new URL(`${origin}/users/${id}`),
    inbox: new URL(`${origin}/inbox`),
  };
  const request = async <T>(
    method: 'GET' | 'DELETE' | 'POST' | 'PUT',
    url: string,
    payload?: object,
  ) => {
    const response = await app.inject({
      method,
      url,
      headers: { origin, cookie },
      ...(payload && { payload }),
    });
    const body = (response.body ? response.json() : undefined) as T;
    return { status: response.statusCode, body };
  };
  const connect = async () => {
    const added = await request('POST', '/api/relays', {
      inboxUrl: relay.relayInbox.href,
    });
    expect(added.status).toBe(201);
    await until(async () => {
      const list = await request<Relays>('GET', '/api/relays');
      return list.body.items[0]?.state === 'accepted';
    });
    return (await request<Relays>('GET', '/api/relays')).body.items[0]!.id;
  };
  const texts = async (url: string) =>
    (await request<Timeline>('GET', url)).body.items.map(
      (item) => item.contentHtml ?? item.content ?? '',
    );
  return { me, request, connect, texts };
}

let sequence = 0;
/** El bob de la otra instancia publica y se lo manda al relay. */
async function publishToRelay(content: string, extra: object = {}) {
  const id = `r${++sequence}`;
  await other.send(
    { actorId: relay.relayUri, inbox: relay.relayInbox },
    new Create({
      id: new URL(`${other.origin}/activities/${id}`),
      actor: other.actorUri,
      object: other.note(id, `<p>${content}</p>`, extra),
      to: new URL('https://www.w3.org/ns/activitystreams#Public'),
    }),
  );
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 1000));

describe('relays', () => {
  it('se suscribe, recibe lo reenviado en Fediverso y no en Inicio', async () => {
    const instance = await setup();
    await instance.connect();

    await publishToRelay('llega por el relay');
    await until(async () =>
      (await instance.texts('/api/timeline/federated')).some((text) =>
        text.includes('llega por el relay'),
      ),
    );
    expect(await instance.texts('/api/timeline')).toEqual([]);
  });

  it('pide a su origen lo que el relay solo anuncia', async () => {
    const instance = await setup();
    await instance.connect();

    const note = other.note('anunciada', '<p>solo anunciada</p>');
    await relay.announce(instance.me, note.id!);
    await until(async () =>
      (await instance.texts('/api/timeline/federated')).some((text) =>
        text.includes('solo anunciada'),
      ),
    );
  });

  it('envía al relay lo público y solo lo público', async () => {
    const instance = await setup();
    await instance.connect();

    await instance.request('POST', '/api/posts', {
      content: 'para pocos',
      visibility: 'followers',
    });
    await instance.request('POST', '/api/posts', {
      content: 'sin listar',
      visibility: 'unlisted',
    });
    await instance.request('POST', '/api/posts', { content: 'para todos' });
    const creates = () => relay.received.filter((activity) => activity instanceof Create);
    await until(() => creates().length === 1);
    await pause();
    expect(creates()).toHaveLength(1);
  });

  it('al quitarlo avisa al relay y deja de aceptar desconocidos', async () => {
    const instance = await setup();
    const id = await instance.connect();

    expect((await instance.request('DELETE', `/api/relays/${id}`)).status).toBe(204);
    await until(() => relay.received.some((activity) => activity instanceof Undo));
    expect(relay.received.some((activity) => activity instanceof Follow)).toBe(true);

    await publishToRelay('ya no interesa');
    await pause();
    expect(await instance.texts('/api/timeline/federated')).toEqual([]);
  });

  it('rechaza direcciones que no sirven y duplicados', async () => {
    const instance = await setup();
    for (const inboxUrl of ['nada', 'ftp://relay.example/inbox']) {
      const added = await instance.request('POST', '/api/relays', { inboxUrl });
      expect(added.status).toBe(400);
    }
    await instance.connect();
    const again = await instance.request('POST', '/api/relays', {
      inboxUrl: relay.relayInbox.href,
    });
    expect(again.status).toBe(400);
  });
});

interface Shown {
  items: { author: { id: string }; sensitive: boolean; attachments: unknown[] }[];
}

describe('moderación', () => {
  const measures = {
    blocked: false,
    silenced: false,
    sensitive: false,
    rejectMedia: false,
  };

  it('oculta, marca como sensible y rechaza adjuntos de una cuenta', async () => {
    const instance = await setup();
    await instance.connect();
    await publishToRelay('con foto', {
      attachments: [{ url: `${other.origin}/foto.jpg`, description: 'una foto' }],
    });
    const federated = async () =>
      (await instance.request<Shown>('GET', '/api/timeline/federated')).body.items;
    await until(async () => (await federated()).length === 1);
    const [post] = await federated();
    expect(post).toMatchObject({ sensitive: false });
    expect(post!.attachments).toHaveLength(1);
    const url = `/api/moderation/accounts/${post!.author.id}`;
    const apply = async (changes: Partial<typeof measures>) => {
      const response = await instance.request('PUT', url, { ...measures, ...changes });
      expect(response.status).toBe(204);
    };

    await apply({ sensitive: true });
    expect((await federated())[0]).toMatchObject({ sensitive: true });
    await apply({ rejectMedia: true });
    expect((await federated())[0]!.attachments).toEqual([]);
    await apply({ silenced: true });
    expect(await federated()).toEqual([]);
    expect((await instance.request('GET', url)).body).toEqual({
      ...measures,
      silenced: true,
    });
    await apply({ blocked: true });
    expect((await instance.request('GET', url)).body).toEqual({
      ...measures,
      blocked: true,
    });

    await apply({});
    expect(await federated()).toHaveLength(1);
    const overview = await instance.request<{ items: unknown[] }>(
      'GET',
      '/api/moderation',
    );
    expect(overview.body.items).toEqual([]);
  });

  it('respeta la marca de sensible de quien publica', async () => {
    const instance = await setup();
    await instance.connect();
    await publishToRelay('ojo', { sensitive: true });
    await until(async () => {
      const page = await instance.request<Shown>('GET', '/api/timeline/federated');
      return page.body.items[0]?.sensitive === true;
    });
  });
});
