import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import {
  Create,
  Delete,
  Flag,
  Follow,
  Reject,
  Tombstone,
  Undo,
  Update,
} from '@fedify/vocab';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { freePort, startFakeRemote, until } from './fake-remote.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const PASSWORD = 'una-contraseña-de-prueba';

const { client, db } = createDatabase(testDatabaseUrl());
let remote: Awaited<ReturnType<typeof startFakeRemote>>;
beforeAll(async () => {
  remote = await startFakeRemote();
});
afterAll(async () => {
  await remote.close();
  await client.end();
});

let origin: string;
let stop: () => Promise<void>;

beforeEach(async () => {
  await db.execute(
    sql`truncate local_account, follower, remote_account, block, relay cascade`,
  );
  remote.received.length = 0;
  remote.state.autoAccept = true;
  remote.state.bio = '<p>Soy bob</p>';
});
afterEach(async () => {
  await stop();
});

async function setup() {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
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

  const request = async <T>(
    method: 'GET' | 'PUT' | 'DELETE' | 'POST',
    url: string,
    payload?: object,
  ) => {
    const response = await app.inject({
      method,
      url,
      headers: { origin, cookie },
      ...(payload && { payload }),
    });
    return { status: response.statusCode, body: response.json<T>() };
  };

  const me = {
    actorId: new URL(`${origin}/users/${id}`),
    inbox: new URL(`${origin}/inbox`),
  };
  return { app, request, me, cookie };
}

type Instance = Awaited<ReturnType<typeof setup>>;
interface Account {
  id: string;
  handle: string;
  bioHtml: string;
  following: string;
  followsYou: boolean;
}
interface Entry {
  kind: 'local' | 'remote';
  contentHtml?: string;
  content?: string;
  contentWarning?: string | null;
}
interface Page {
  items: Entry[];
  nextCursor: string | null;
}

const find = (instance: Instance) =>
  instance.request<Account>(
    'GET',
    `/api/accounts/search?q=${encodeURIComponent(remote.actorUri.href)}`,
  );
const account = async (instance: Instance, id: string) =>
  (await instance.request<Account>('GET', `/api/accounts/${id}`)).body;
const timeline = async (instance: Instance, query = '') =>
  (await instance.request<Page>('GET', `/api/timeline${query}`)).body;
const texts = async (instance: Instance) =>
  (await timeline(instance)).items.map((i) =>
    i.kind === 'local' ? i.content : i.contentHtml,
  );

async function followBob(instance: Instance) {
  const { body } = await find(instance);
  await instance.request('PUT', `/api/accounts/${body.id}/follow`);
  await until(async () => (await account(instance, body.id)).following === 'accepted');
  return body.id;
}

let sequence = 0;
const wrap = <T>(
  type: new (values: { id: URL; actor: URL; object: never }) => T,
  object: unknown,
) =>
  new type({
    id: new URL(`${remote.origin}/activities/${++sequence}`),
    actor: remote.actorUri,
    object: object as never,
  });

/** Envía algo de bob y da tiempo a que se procese. */
async function deliver(instance: Instance, activity: Parameters<typeof remote.send>[1]) {
  await remote.send(instance.me, activity);
  await new Promise((resolve) => setTimeout(resolve, 400));
}

describe('buscar y seguir', () => {
  it('exige sesión', async () => {
    const instance = await setup();
    for (const url of ['/api/timeline', '/api/following', '/api/accounts/search?q=a']) {
      expect((await instance.app.inject({ url })).statusCode).toBe(401);
    }
  });

  it('no permite que otra web provoque una búsqueda', async () => {
    const instance = await setup();
    const response = await instance.app.inject({
      url: `/api/accounts/search?q=${encodeURIComponent(remote.actorUri.href)}`,
      headers: { cookie: instance.cookie, 'sec-fetch-site': 'cross-site' },
    });
    expect(response.statusCode).toBe(403);
  });

  it('encuentra una cuenta remota con la biografía saneada', async () => {
    const instance = await setup();
    remote.state.bio = '<p onclick="x()">Hola<script>alert(1)</script></p>';
    const { status, body } = await find(instance);
    expect(status).toBe(200);
    expect(body).toMatchObject({ following: 'none', followsYou: false });
    expect(body.bioHtml).toBe('<p>Hola</p>');
    expect(body.handle).toBe(`bob@${new URL(remote.origin).host}`);
    expect(JSON.stringify(body)).not.toContain('inbox');
  });

  it('pasa de pendiente a aceptado y permite dejar de seguir', async () => {
    const instance = await setup();
    remote.state.autoAccept = false;
    const { body } = await find(instance);
    const url = `/api/accounts/${body.id}/follow`;

    expect((await instance.request<Account>('PUT', url)).body.following).toBe('pending');
    await instance.request('PUT', url);
    await until(() => remote.received.some((a) => a instanceof Follow));
    expect(remote.received.filter((a) => a instanceof Follow)).toHaveLength(1);

    expect((await instance.request<Account>('DELETE', url)).body.following).toBe('none');
    await until(() => remote.received.some((a) => a instanceof Undo));
  });

  it('olvida el seguimiento rechazado', async () => {
    const instance = await setup();
    remote.state.autoAccept = false;
    const { body } = await find(instance);
    await instance.request('PUT', `/api/accounts/${body.id}/follow`);
    await until(() => remote.received.length === 1);
    await remote.send(instance.me, wrap(Reject, remote.received[0]));
    await until(async () => (await account(instance, body.id)).following === 'none');
  });

  it('lista seguidos y seguidores', async () => {
    const instance = await setup();
    await followBob(instance);
    await remote.send(
      instance.me,
      new Follow({
        id: new URL(`${remote.origin}/follows/me`),
        actor: remote.actorUri,
        object: instance.me.actorId,
      }),
    );
    await until(async () => {
      const { body } = await instance.request<{ items: Account[] }>(
        'GET',
        '/api/followers',
      );
      return body.items.length === 1;
    });
    const { body } = await instance.request<{ items: Account[] }>(
      'GET',
      '/api/following',
    );
    expect(body.items).toMatchObject([{ following: 'accepted', followsYou: true }]);
  });
});

describe('timeline federado', () => {
  it('mezcla lo propio y lo seguido, saneado, con edición y borrado', async () => {
    const instance = await setup();
    const bob = await followBob(instance);
    await instance.request('POST', '/api/posts', { content: 'mía' });

    const note = remote.note('1', '<p>de bob<img src=x onerror=alert(1)></p>', {
      summary: 'aviso',
    });
    await remote.send(instance.me, wrap(Create, note));
    await until(async () => (await timeline(instance)).items.length === 2);
    expect(await texts(instance)).toEqual(['<p>de bob</p>', 'mía']);
    expect((await timeline(instance)).items[0]).toMatchObject({
      kind: 'remote',
      contentWarning: 'aviso',
    });

    // Paginado entre las dos fuentes.
    const first = await timeline(instance, '?limit=1');
    const second = await timeline(instance, `?limit=1&cursor=${first.nextCursor}`);
    expect(second.items[0]?.content).toBe('mía');
    expect(second.nextCursor).toBeNull();

    const profile = await instance.request<Page>('GET', `/api/accounts/${bob}/posts`);
    expect(profile.body.items).toHaveLength(1);

    await deliver(instance, wrap(Update, remote.note('1', '<p>editada</p>')));
    expect(await texts(instance)).toEqual(['<p>editada</p>', 'mía']);

    const tombstone = new Tombstone({ id: note.id });
    await deliver(instance, wrap(Delete, tombstone));
    expect(await texts(instance)).toEqual(['mía']);

    // Un Create reenviado no la resucita.
    await deliver(instance, wrap(Create, note));
    expect(await texts(instance)).toEqual(['mía']);
  });

  it('respeta un Delete que llega antes que su Create', async () => {
    const instance = await setup();
    await followBob(instance);
    const note = remote.note('2', 'fantasma');
    await deliver(instance, wrap(Delete, new Tombstone({ id: note.id })));
    await deliver(instance, wrap(Create, note));
    expect((await timeline(instance)).items).toHaveLength(0);
  });

  it('ignora lo que no es público, ajeno o de cuentas no seguidas', async () => {
    const instance = await setup();
    const unfollowed = remote.note('3', 'sin seguir');
    await find(instance);
    await deliver(instance, wrap(Create, unfollowed));

    await followBob(instance);
    await deliver(
      instance,
      wrap(Create, remote.note('4', 'privada', { to: instance.me.actorId })),
    );
    await deliver(
      instance,
      wrap(
        Create,
        remote.note('5', 'de otra persona', {
          attribution: new URL(`${remote.origin}/users/mallory`),
        }),
      ),
    );
    expect((await timeline(instance)).items).toHaveLength(0);
  });

  it('dejar de seguir oculta sus publicaciones y borrar la cuenta las elimina', async () => {
    const instance = await setup();
    const bob = await followBob(instance);
    await remote.send(instance.me, wrap(Create, remote.note('6', 'hola')));
    await until(async () => (await timeline(instance)).items.length === 1);

    await instance.request('DELETE', `/api/accounts/${bob}/follow`);
    expect((await timeline(instance)).items).toHaveLength(0);

    await remote.send(instance.me, wrap(Delete, remote.actorUri));
    await until(async () => {
      const rows = await db.execute(sql`select 1 from remote_post`);
      return rows.length === 0;
    });
  });
});

describe('emoticonos de otras cuentas', () => {
  it('se guardan con su nombre y se pintan en su biografía', async () => {
    const instance = await setup();
    remote.state.emoji = true;
    remote.state.bio = '<p>Soy :gato:</p>';
    const { body } = await instance.request<{
      displayName: string;
      bioHtml: string;
      emojis: { shortcode: string; url: string }[];
    }>('GET', `/api/accounts/search?q=${encodeURIComponent(remote.actorUri.href)}`);
    remote.state.emoji = false;
    expect(body.displayName).toBe('Bob :gato:');
    expect(body.emojis).toMatchObject([{ shortcode: 'gato' }]);
    expect(body.bioHtml).toContain('<img class="emoji"');
  });
});

describe('cuentas automáticas', () => {
  it('marca como bot a la que se anuncia como servicio', async () => {
    const instance = await setup();
    remote.state.bot = true;
    const { body } = await instance.request<{ bot: boolean }>(
      'GET',
      `/api/accounts/search?q=${encodeURIComponent(remote.actorUri.href)}`,
    );
    remote.state.bot = false;
    expect(body.bot).toBe(true);
  });
});

describe('denuncias', () => {
  it('avisa al servidor de la cuenta con un Flag y el comentario', async () => {
    const instance = await setup();
    const found = await instance.request<{ id: string }>(
      'GET',
      `/api/accounts/search?q=${encodeURIComponent(remote.actorUri.href)}`,
    );
    const response = await instance.app.inject({
      method: 'POST',
      url: `/api/moderation/accounts/${found.body.id}/report`,
      headers: { origin, cookie: instance.cookie },
      payload: { comment: 'spam' },
    });
    expect(response.statusCode).toBe(204);
    await until(() => remote.received.some((activity) => activity instanceof Flag));
    const flag = remote.received.find((activity) => activity instanceof Flag)!;
    expect(flag.objectId?.href).toBe(remote.actorUri.href);
    expect(flag.actorId?.href).toBe(instance.me.actorId.href);
    expect(String(flag.content)).toBe('spam');
  });
});

describe('ocultar bots', () => {
  it('saca de la cronología federada a los bots que no se siguen', async () => {
    const instance = await setup();
    await db.execute(sql`
      with account as (
        insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri, bot)
        values ('https://remoto.example/robot', 'robot@remoto.example', 'Robot', '',
          'https://remoto.example/robot', 'https://remoto.example/inbox', true) returning id
      )
      insert into remote_post (account_id, uri, content_html, url, created_at, visibility)
      select id, 'https://remoto.example/1', '<p>bip</p>', 'https://remoto.example/1',
        now(), 'public' from account`);
    const count = async () =>
      (await instance.request<{ items: object[] }>('GET', '/api/timeline/federated')).body
        .items.length;
    expect(await count()).toBe(1);
    await instance.app.inject({
      method: 'PUT',
      url: '/api/instance/bots',
      headers: { origin, cookie: instance.cookie },
      payload: { hide: true },
    });
    expect(await count()).toBe(0);
    await db.execute(sql`truncate instance_settings`);
  });
});
