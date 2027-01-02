import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import { Create, Document, Hashtag, Note, Update } from '@fedify/vocab';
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
  postId?: string;
  content: string;
  contentHtml: string;
  editedAt: string | null;
  favourites: number;
  boosts: number;
  replyingTo: { handle: string } | null;
  attachments: { url: string; description: string }[];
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
  const upload = (data: Buffer, headers: Record<string, string> = { origin, cookie }) =>
    app.inject({
      method: 'POST',
      url: '/api/media',
      headers: { ...headers, 'content-type': 'image/png' },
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
  return { app, origin, request, upload, deliver, received, me };
}

let sequence = 0;
const create = (object: Note) =>
  new Create({
    id: new URL(`${remote.origin}/activities/r${++sequence}`),
    actor: remote.actorUri,
    object,
  });

const png = () =>
  sharp({ create: { width: 30, height: 20, channels: 3, background: '#0a0' } })
    .png()
    .toBuffer();

describe('imágenes', () => {
  it('se suben, se publican, se federan y se borran con la publicación', async () => {
    const instance = await setup();
    await instance.request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    const uploaded = await instance.upload(await png());
    expect(uploaded.statusCode).toBe(201);
    const { id: mediaId } = uploaded.json<{ id: string }>();
    // Sin publicar no se sirve.
    const before = await instance.app.inject({ url: `/api/media/${mediaId}` });
    expect(before.statusCode).toBe(404);

    const host = new URL(remote.origin).host;
    const { body } = await instance.request('POST', '/api/posts', {
      content: `@bob@${host}`,
      media: [{ id: mediaId, description: 'un cuadro verde' }],
    });
    expect(body.attachments).toMatchObject([{ description: 'un cuadro verde' }]);
    const file = await instance.app.inject({ url: body.attachments[0]!.url });
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.headers['cache-control']).toBe('public, max-age=86400');
    expect(file.headers['content-length']).toBe(String(file.rawPayload.byteLength));

    const sent = await instance.received(Create);
    const note = (await sent.getObject()) as Note;
    const attached = [];
    for await (const item of note.getAttachments()) attached.push(item);
    expect(attached[0]).toBeInstanceOf(Document);
    expect(String((attached[0] as Document).name)).toBe('un cuadro verde');

    const reused = await instance.request('POST', '/api/posts', {
      content: 'otra vez',
      media: [{ id: mediaId, description: '' }],
    });
    expect(reused.status).toBe(400);

    await instance.request('DELETE', `/api/posts/${body.id}`);
    const after = await instance.app.inject({ url: `/api/media/${mediaId}` });
    expect(after.statusCode).toBe(404);
  });

  it('no deja en cachés compartidas lo que no es público', async () => {
    const instance = await setup();
    // Un mensaje directo necesita a quién.
    await instance.request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    const bob = `@bob@${new URL(remote.origin).host}`;
    for (const visibility of ['followers', 'direct']) {
      const uploaded = await instance.upload(await png());
      const { body } = await instance.request('POST', '/api/posts', {
        content: `${bob} solo para algunos`,
        visibility,
        media: [{ id: uploaded.json<{ id: string }>().id, description: '' }],
      });
      const url = body.attachments[0]!.url;
      const file = await instance.app.inject({ url });
      expect(file.headers['cache-control']).toBe('private, max-age=86400');
    }
  });

  it('exige sesión, el mismo origen y que sea una imagen', async () => {
    const instance = await setup();
    const data = await png();
    expect((await instance.upload(data, { origin: instance.origin })).statusCode).toBe(
      401,
    );
    expect(
      (await instance.upload(data, { origin: 'https://otra.example' })).statusCode,
    ).toBe(403);
    expect((await instance.upload(Buffer.from('<svg/>'))).statusCode).toBe(400);
  });
});

describe('respuestas a otros servidores', () => {
  it('un enlace adjunto no cuenta como archivo', async () => {
    const instance = await setup();
    await instance.request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    const original = remote.note('l1', '<p>noticia</p>', {
      mention: instance.me.actorId,
      linked: 'https://noticias.example/una',
    });
    await instance.deliver(create(original));
    const { body } = await instance.request<{ items: { post: object }[] }>(
      'GET',
      '/api/notifications',
    );
    expect(body.items[0]!.post).toMatchObject({
      hasAttachments: false,
      attachments: [],
    });
  });

  it('sin formato declarado, lo dice la clase del adjunto', async () => {
    const instance = await setup();
    await instance.request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    const original = remote.note('u1', '<p>foto</p>', {
      mention: instance.me.actorId,
      attachments: [
        { url: `${remote.origin}/getBlob?cid=abc`, description: '', untyped: true },
      ],
    });
    await instance.deliver(create(original));
    const { body } = await instance.request<{ items: { post: object }[] }>(
      'GET',
      '/api/notifications',
    );
    expect(body.items[0]!.post).toMatchObject({
      attachments: [{ mediaType: 'image/jpeg' }],
    });
  });

  it('responde mencionando al autor y muestra la conversación', async () => {
    const instance = await setup();
    await instance.request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    const original = remote.note('q1', '<p>¿pregunta?</p>', {
      mention: instance.me.actorId,
      attachments: [{ url: `${remote.origin}/foto.jpg`, description: 'una foto' }],
    });
    await instance.deliver(create(original));
    const notices = await instance.request<{ items: { post: View }[] }>(
      'GET',
      '/api/notifications',
    );
    const incoming = notices.body.items[0]!.post;
    expect(incoming.attachments).toMatchObject([{ description: 'una foto' }]);

    const { body } = await instance.request('POST', '/api/posts', {
      content: 'respuesta',
      inReplyToRemoteId: incoming.postId,
    });
    expect(body.replyingTo?.handle).toContain('bob@');
    const note = (await (await instance.received(Create)).getObject()) as Note;
    expect(note.replyTargetId?.href).toBe(original.id!.href);
    expect(note.ccIds.map(String)).toContain(remote.actorUri.href);

    // Bob responde a nuestra respuesta.
    await instance.deliver(
      create(
        remote.note('q2', '<p>gracias</p>', {
          replyTarget: new URL(`${instance.me.actorId.href}/posts/${body.id}`),
        }),
      ),
    );
    const thread = await instance.request<{ parent: View; replies: View[] }>(
      'GET',
      `/api/posts/${body.id}`,
    );
    expect(thread.body.parent.contentHtml).toContain('pregunta');
    expect(thread.body.replies).toMatchObject([{ contentHtml: '<p>gracias</p>' }]);
  });

  it('no responde a lo que no existe', async () => {
    const instance = await setup();
    const { status } = await instance.request('POST', '/api/posts', {
      content: 'hola',
      inReplyToRemoteId: '00000000-0000-4000-8000-000000000000',
    });
    expect(status).toBe(400);
  });
});

describe('etiquetas y edición', () => {
  it('federa las etiquetas, permite editar y lista por etiqueta', async () => {
    const instance = await setup();
    await instance.request('GET', `/api/accounts/search?q=${remote.actorUri.href}`);
    const host = new URL(remote.origin).host;
    const { body } = await instance.request('POST', '/api/posts', {
      content: `@bob@${host} #Uno`,
    });
    const note = (await (await instance.received(Create)).getObject()) as Note;
    const tags = [];
    for await (const tag of note.getTags()) tags.push(tag);
    expect(tags.find((t) => t instanceof Hashtag)).toBeDefined();

    // Al quitar la mención, a bob le sigue llegando el cambio.
    const edited = await instance.request('PATCH', `/api/posts/${body.id}`, {
      content: 'ahora #dos',
    });
    expect(edited.body.editedAt).not.toBeNull();
    const updated = (await (await instance.received(Update)).getObject()) as Note;
    expect(String(updated.content)).toContain('ahora');
    expect(updated.updated).not.toBeNull();

    const count = async (tag: string) =>
      (await instance.request<{ items: View[] }>('GET', `/api/tags/${tag}`)).body.items
        .length;
    expect(await count('DOS')).toBe(1);
    expect(await count('uno')).toBe(0);

    const empty = await instance.request('PATCH', `/api/posts/${body.id}`, {
      content: ' ',
    });
    expect(empty.status).toBe(400);
  });
});
