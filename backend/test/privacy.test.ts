import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import {
  Accept,
  Create,
  Delete,
  Follow,
  type Note,
  PUBLIC_COLLECTION,
  Reject,
  Update,
} from '@fedify/vocab';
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
let remote: Awaited<ReturnType<typeof startFakeRemote>>;
beforeAll(async () => {
  remote = await startFakeRemote();
});
afterAll(async () => {
  await remote.close();
  await client.end();
});

let stop: () => Promise<void>;
beforeEach(async () => {
  await db.execute(
    sql`truncate local_account, follower, remote_account, block, relay cascade`,
  );
  remote.received.length = 0;
});
afterEach(async () => {
  await stop();
});

interface View {
  id: string;
  visibility: string;
  content: string;
  contentHtml: string;
  attachments: { id: string; url: string; mediaType: string }[];
}
interface Items {
  items: View[];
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
  const upload = async (data: Buffer) =>
    app.inject({
      method: 'POST',
      url: '/api/media',
      headers: { origin, cookie, 'content-type': 'application/octet-stream' },
      payload: data,
    });
  const deliver = async (activity: Parameters<typeof remote.send>[1]) => {
    await remote.send(me, activity);
    await new Promise((resolve) => setTimeout(resolve, 500));
  };
  const received = async <T extends object>(type: new (...args: never[]) => T) => {
    await until(() => remote.received.some((a) => a instanceof type));
    return remote.received.find((a) => a instanceof type) as T;
  };
  const findBob = async () =>
    (await request('GET', `/api/accounts/search?q=${remote.actorUri.href}`)).body.id;
  const follow = () =>
    deliver(
      new Follow({
        id: new URL(`${remote.origin}/follows/${++sequence}`),
        actor: remote.actorUri,
        object: me.actorId,
      }),
    );
  return { app, origin, request, upload, deliver, received, me, findBob, follow };
}

let sequence = 0;
const create = (object: Note) =>
  new Create({
    id: new URL(`${remote.origin}/activities/p${++sequence}`),
    actor: remote.actorUri,
    object,
  });
const handle = () => `@bob@${new URL(remote.origin).host}`;

describe('aprobación de seguidores', () => {
  it('espera, acepta y expulsa', async () => {
    const instance = await setup();
    const bob = await instance.findBob();
    await instance.request('PATCH', '/api/profile', { manuallyApprovesFollowers: true });
    await instance.follow();

    const list = async (path: string) =>
      (await instance.request<Items>('GET', path)).body.items.length;
    expect(await list('/api/follow-requests')).toBe(1);
    expect(await list('/api/followers')).toBe(0);
    expect(remote.received.some((a) => a instanceof Accept)).toBe(false);
    // Pendiente no es seguidor: lo privado no le llega.
    await instance.request('POST', '/api/posts', {
      content: 'secreto',
      visibility: 'followers',
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(remote.received.some((a) => a instanceof Create)).toBe(false);

    await instance.request('PUT', `/api/accounts/${bob}/follower`);
    await instance.received(Accept);
    expect(await list('/api/followers')).toBe(1);

    await instance.request('DELETE', `/api/accounts/${bob}/follower`);
    await instance.received(Reject);
    expect(await list('/api/followers')).toBe(0);
  });
});

describe('visibilidad', () => {
  it('un mensaje directo solo va a quien se menciona y no se publica', async () => {
    const instance = await setup();
    await instance.findBob();
    const { body } = await instance.request('POST', '/api/posts', {
      content: `${handle()} entre nosotros`,
      visibility: 'direct',
    });
    const sent = await instance.received(Create);
    const audience = [...sent.toIds, ...sent.ccIds].map(String);
    expect(audience).toEqual([remote.actorUri.href]);

    const uri = `${instance.me.actorId.href}/posts/${body.id}`;
    const headers = { accept: 'application/activity+json' };
    expect((await fetch(uri, { headers })).status).toBe(404);
    const outbox = await fetch(`${instance.me.actorId.href}/outbox?cursor=`, { headers });
    expect(await outbox.text()).not.toContain('entre nosotros');

    const at = async (path: string) =>
      (await instance.request<Items>('GET', path)).body.items.length;
    expect(await at('/api/messages')).toBe(1);
    expect(await at('/api/timeline')).toBe(0);
    expect(await at('/api/posts')).toBe(0);

    // Contestar y editar sin escribir la mención conserva al destinatario.
    const reply = await instance.request<{ mentions: unknown[] }>('POST', '/api/posts', {
      content: 'y otra cosa',
      inReplyToId: body.id,
    });
    expect(reply.body.mentions).toHaveLength(1);
    const edited = await instance.request<{ mentions: unknown[] }>(
      'PATCH',
      `/api/posts/${body.id}`,
      { content: 'sin mención' },
    );
    expect(edited.body.mentions).toHaveLength(1);

    await instance.request('DELETE', `/api/posts/${body.id}`);
    const deleted = await instance.received(Delete);
    expect([...deleted.toIds, ...deleted.ccIds].map(String)).toEqual([
      remote.actorUri.href,
    ]);
  });

  it('no envía un directo sin destinatario', async () => {
    const instance = await setup();
    for (const content of ['a nadie', '@quien@no-existe.invalid hola']) {
      const { status } = await instance.request('POST', '/api/posts', {
        content,
        visibility: 'direct',
      });
      expect(status).toBe(400);
    }
  });

  it('recibe directos, hereda la visibilidad al responder y no los republica', async () => {
    const instance = await setup();
    await instance.findBob();
    // Sin ir dirigido a nosotros, se descarta.
    await instance.deliver(
      create(
        remote.note('d0', '<p>ajeno</p>', {
          to: new URL(`${remote.origin}/users/carol`),
          mention: instance.me.actorId,
        }),
      ),
    );
    await instance.deliver(
      create(
        remote.note('d1', '<p>privado</p>', {
          to: instance.me.actorId,
          mention: instance.me.actorId,
        }),
      ),
    );
    const { body } = await instance.request<{ items: (View & { postId: string })[] }>(
      'GET',
      '/api/messages',
    );
    expect(body.items).toMatchObject([
      { visibility: 'direct', contentHtml: '<p>privado</p>' },
    ]);
    const postId = body.items[0]!.postId;
    expect(
      (await instance.request('PUT', `/api/remote-posts/${postId}/boost`)).status,
    ).toBe(400);
    const reply = await instance.request('POST', '/api/posts', {
      content: 'vale',
      inReplyToRemoteId: postId,
    });
    expect(reply.body.visibility).toBe('direct');
  });

  it('marca «sin listar» con lo público en copia', async () => {
    const instance = await setup();
    await instance.findBob();
    await instance.request('POST', '/api/posts', {
      content: `${handle()} hola`,
      visibility: 'unlisted',
    });
    const sent = await instance.received(Create);
    expect(sent.toIds.map(String)).not.toContain(PUBLIC_COLLECTION.href);
    expect(sent.ccIds.map(String)).toContain(PUBLIC_COLLECTION.href);
  });
});

describe('audio, vídeo y edición de adjuntos', () => {
  const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(97, 7)]);

  it('sirve el audio por tramos y permite cambiar los archivos', async () => {
    const instance = await setup();
    await instance.findBob();
    const audio = (await instance.upload(mp3)).json<{ id: string }>();
    const { body } = await instance.request('POST', '/api/posts', {
      content: `${handle()} escucha`,
      media: [{ id: audio.id, description: 'un sonido' }],
    });
    expect(body.attachments[0]!.mediaType).toBe('audio/mpeg');

    const url = body.attachments[0]!.url;
    const part = await instance.app.inject({ url, headers: { range: 'bytes=0-2' } });
    expect(part.statusCode).toBe(206);
    expect(part.body).toBe('ID3');
    expect(part.headers['content-range']).toBe('bytes 0-2/100');
    const outside = await instance.app.inject({
      url,
      headers: { range: 'bytes=500-' },
    });
    expect(outside.statusCode).toBe(416);
    expect((await instance.app.inject({ url })).rawPayload).toEqual(mp3);

    const png = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#0a0' },
    })
      .png()
      .toBuffer();
    const image = (await instance.upload(png)).json<{ id: string }>();
    const edited = await instance.request('PATCH', `/api/posts/${body.id}`, {
      content: body.content,
      media: [{ id: image.id, description: 'ahora una imagen' }],
    });
    expect(edited.body.attachments).toMatchObject([{ mediaType: 'image/webp' }]);
    expect((await instance.app.inject({ url })).statusCode).toBe(404);

    const note = (await (await instance.received(Update)).getObject()) as Note;
    const files = [];
    for await (const file of note.getAttachments()) files.push(file);
    expect(files.map((file) => String(file.name))).toEqual(['ahora una imagen']);
  });

  it('rechaza lo que no es imagen, audio ni vídeo', async () => {
    const instance = await setup();
    const heic = Buffer.concat([Buffer.from('\0\0\0\x18ftypheic'), Buffer.alloc(20)]);
    expect((await instance.upload(heic)).statusCode).toBe(400);
  });
});
