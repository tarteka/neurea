import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import { Create, Image, Person, PropertyValue } from '@fedify/vocab';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { freePort, startFakeRemote, until } from './fake-remote.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const PASSWORD = 'una-contraseña-de-prueba';

const { client, db } = createDatabase(testDatabaseUrl());
type Remote = Awaited<ReturnType<typeof startFakeRemote>>;
let remote: Remote;
/** Un tercer servidor, para las conversaciones «entre otros». */
let other: Remote;
beforeAll(async () => {
  remote = await startFakeRemote();
  other = await startFakeRemote();
});
afterAll(async () => {
  await remote.close();
  await other.close();
  await client.end();
});

let stop: () => Promise<void>;
beforeEach(async () => {
  await db.execute(
    sql`truncate local_account, follower, remote_account, block, relay, account_list, followed_tag, tag_server cascade`,
  );
  remote.received.length = 0;
});
afterEach(async () => {
  await stop();
});

interface View {
  id: string;
  postId: string;
  kind?: string;
  contentHtml: string;
  content: string;
}
interface Items {
  items: View[];
}
interface Thread {
  partial: boolean;
  items: { id: string; depth: number; post: View | null }[];
}
interface Profile {
  headerUrl: string | null;
  fields: { name: string; value: string; verifiedAt: string | null }[];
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
  const request = async <T = View>(
    method: 'GET' | 'PUT' | 'DELETE' | 'POST' | 'PATCH',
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
  const followBob = async () => {
    const found = await request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    await request('PUT', `/api/accounts/${found.body.id}/follow`);
    await until(async () => {
      const account = await request<{ following: string }>(
        'GET',
        `/api/accounts/${found.body.id}`,
      );
      return account.body.following === 'accepted';
    });
    return found.body.id;
  };
  const deliver = async (activity: Parameters<Remote['send']>[1]) => {
    await remote.send(me, activity);
    await new Promise((resolve) => setTimeout(resolve, 500));
  };
  const items = async (url: string) => (await request<Items>('GET', url)).body.items;
  return { app, origin, cookie, request, followBob, deliver, items, me };
}

let sequence = 0;
const create = (object: ReturnType<Remote['note']>) =>
  new Create({
    id: new URL(`${remote.origin}/activities/d${++sequence}`),
    actor: remote.actorUri,
    object,
  });

describe('cabecera y campos del perfil', () => {
  it('publica la cabecera y marca solo los enlaces que devuelven el enlace', async () => {
    const instance = await setup();
    remote.state.page = `<a rel="me" href="${instance.origin}/@ana">yo</a>`;
    const png = await sharp({
      create: { width: 30, height: 30, channels: 3, background: '#00f' },
    })
      .png()
      .toBuffer();
    const upload = await instance.app.inject({
      method: 'PUT',
      url: '/api/profile/header',
      headers: {
        origin: instance.origin,
        cookie: instance.cookie,
        'content-type': 'image/png',
      },
      payload: png,
    });
    expect(upload.json<Profile>().headerUrl).toMatch(/^\/api\/header\?v=/);
    const served = await instance.app.inject({ url: '/api/header' });
    expect((await sharp(served.rawPayload).metadata()).width).toBe(1500);

    const { body } = await instance.request<Profile>('PATCH', '/api/profile', {
      fields: [
        { name: 'Web', value: `${remote.origin}/yo` },
        { name: 'Otra', value: `${other.origin}/yo` },
        { name: 'Pueblo', value: '<b>Enlace</b>' },
      ],
    });
    expect(body.fields.map((field) => field.verifiedAt !== null)).toEqual([
      true,
      false,
      false,
    ]);

    const response = await fetch(instance.me.actorId, {
      headers: { accept: 'application/activity+json' },
    });
    const person = await Person.fromJsonLd(await response.json());
    expect(await person.getImage()).toBeInstanceOf(Image);
    const values: string[] = [];
    for await (const item of person.getAttachments()) {
      if (item instanceof PropertyValue) values.push(String(item.value));
    }
    expect(values[0]).toContain('rel="me');
    expect(values[2]).toBe('&lt;b&gt;Enlace&lt;/b&gt;');
  });
});

describe('búsqueda y listas', () => {
  it('busca en lo propio y lo recibido sin interpretar comodines', async () => {
    const instance = await setup();
    await instance.followBob();
    await instance.request('POST', '/api/posts', { content: 'Tomates al 100% hoy' });
    await instance.deliver(
      create(remote.note('s1', '<p>Mis <b>toma</b>tes &amp; más</p>')),
    );

    const search = (q: string) =>
      instance.items(`/api/search/posts?q=${encodeURIComponent(q)}`);
    expect(await search('TOMATES')).toHaveLength(2);
    expect(await search('tomates & más')).toHaveLength(1);
    expect(await search('100%')).toHaveLength(1);
    expect(await search('%%')).toHaveLength(0);
    // Las etiquetas HTML no cuentan.
    expect(await search('<b>')).toHaveLength(0);
  });

  it('muestra solo lo de las cuentas de la lista', async () => {
    const instance = await setup();
    const bob = await instance.followBob();
    await instance.deliver(create(remote.note('l1', '<p>de bob</p>')));
    await instance.request('POST', '/api/posts', { content: 'mía' });
    const { body } = await instance.request('POST', '/api/lists', { title: 'Amigos' });

    const posts = () => instance.items(`/api/lists/${body.id}/posts`);
    expect(await posts()).toHaveLength(0);
    await instance.request('PUT', `/api/lists/${body.id}/members/${bob}`);
    expect(await posts()).toMatchObject([{ contentHtml: '<p>de bob</p>' }]);
    await instance.request('DELETE', `/api/accounts/${bob}/follow`);
    expect(await posts()).toHaveLength(0);
  });
});

describe('conversación completa', () => {
  it('sube hasta el origen y trae las respuestas de otros', async () => {
    const instance = await setup();
    await instance.followBob();
    // El origen está en bob; lo contesta alguien de otro servidor, y bob a ese.
    const rootUri = new URL(`${remote.origin}/notes/raiz`);
    const middleUri = new URL(`${other.origin}/notes/medio`);
    const leafUri = new URL(`${remote.origin}/notes/hoja`);
    remote.note('raiz', '<p>origen</p>', { repliesAt: [middleUri] });
    other.note('medio', '<p>de otro</p>', { replyTarget: rootUri, repliesAt: [leafUri] });
    await instance.deliver(
      create(remote.note('hoja', '<p>respuesta</p>', { replyTarget: middleUri })),
    );

    const [leaf] = await instance.items('/api/timeline');
    // Lo guardado sale sin preguntar fuera.
    const stored = await instance.request<Thread>(
      'GET',
      `/api/conversations/${leaf!.postId}?stored=1`,
    );
    expect(stored.body.items.map((item) => item.post?.contentHtml)).toEqual([
      '<p>respuesta</p>',
    ]);
    expect(stored.body.partial).toBe(false);

    const { body } = await instance.request<Thread>(
      'GET',
      `/api/conversations/${leaf!.postId}`,
    );
    expect(body.items.map((item) => [item.depth, item.post?.contentHtml])).toEqual([
      [0, '<p>origen</p>'],
      [1, '<p>de otro</p>'],
      [2, '<p>respuesta</p>'],
    ]);
    expect(body.partial).toBe(false);
  });
});

describe('etiquetas seguidas', () => {
  it('trae al inicio lo que otro servidor conoce de la etiqueta', async () => {
    const instance = await setup();
    remote.note('t1', '<p>con etiqueta</p>', { hashtag: 'Huerta' });
    remote.state.tagged = [`${remote.origin}/notes/t1`];
    await instance.request('PUT', '/api/followed-tags/%23HUERTA');
    await instance.request('PUT', '/api/tag-servers', {
      servers: [new URL(other.origin).host],
    });
    other.state.tagged = remote.state.tagged;

    const refresh = () =>
      instance.request<{ added: number; failed: string[] }>(
        'POST',
        '/api/followed-tags/refresh',
      );
    expect((await refresh()).body).toEqual({ added: 1, failed: [] });
    expect((await refresh()).body.added).toBe(0);
    expect(await instance.items('/api/timeline')).toMatchObject([
      { contentHtml: '<p>con etiqueta</p>' },
    ]);
    await instance.request('DELETE', '/api/followed-tags/huerta');
    expect(await instance.items('/api/timeline')).toHaveLength(0);
  });

  it('no acepta como servidor algo que no sea un dominio', async () => {
    const instance = await setup();
    for (const host of ['https://x.example/ruta', 'a b', 'usuario@x.example']) {
      const { status } = await instance.request('PUT', '/api/tag-servers', {
        servers: [host],
      });
      expect(status).toBe(400);
    }
  });
});
