import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const ORIGIN = 'https://social.example';
const PASSWORD = 'una-contraseña-de-prueba';

const { client, db } = createDatabase(testDatabaseUrl());
afterAll(() => client.end());

let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
afterEach(() => app.close());

beforeEach(async () => {
  await db.execute(sql`truncate local_account cascade`);
  const api = createTestApi(db);
  app = await createApp({
    production: true,
    appOrigin: ORIGIN,
    checkReadiness: () => Promise.resolve(),
    apiRoutes: api.routes,
  });
  await api.identity.accounts.create('ana', PASSWORD);
  const login = await send('POST', '/api/session', {
    username: 'ana',
    password: PASSWORD,
  });
  cookie = String(login.headers['set-cookie']).split(';')[0]!;
});

function send(
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  payload?: object,
  headers: Record<string, string> = {},
) {
  return app.inject({
    method,
    url,
    // Leer exige sesión; para probar lo contrario se usa `app.inject`.
    headers: { origin: ORIGIN, ...(method === 'GET' && { cookie }), ...headers },
    ...(payload && { payload }),
  });
}

async function publish(content: string, inReplyToId?: string): Promise<string> {
  const response = await send('POST', '/api/posts', { content, inReplyToId }, { cookie });
  expect(response.statusCode).toBe(201);
  return response.json<{ id: string }>().id;
}

interface Page {
  items: { id: string; content: string }[];
  nextCursor: string | null;
}
const page = async (query = '') => (await send('GET', `/api/posts${query}`)).json<Page>();

describe('publicaciones', () => {
  it('solo la sesión puede publicar y borrar', async () => {
    const id = await publish('hola');
    expect((await send('POST', '/api/posts', { content: 'x' })).statusCode).toBe(401);
    expect((await send('DELETE', `/api/posts/${id}`)).statusCode).toBe(401);
    expect((await send('GET', `/api/posts/${id}`)).statusCode).toBe(200);
  });

  it.each([
    'posts',
    'posts/00000000-0000-7000-8000-000000000000',
    'tags/x',
    'profile',
    'timeline',
    'notifications',
    'following',
    'followers',
    'blocks',
    'follow-requests',
    'messages',
    'search/posts?q=ab',
    'conversations/00000000-0000-7000-8000-000000000000',
    'lists',
    'followed-tags',
    'accounts/search?q=a@b.example',
    'accounts/00000000-0000-7000-8000-000000000000',
    'accounts/00000000-0000-7000-8000-000000000000/posts',
  ])('sin sesión no se lee %s', async (path) => {
    expect((await app.inject({ url: `/api/${path}` })).statusCode).toBe(401);
  });

  it('sin sesión solo se presenta la instancia', async () => {
    const response = await app.inject({ url: '/api/instance' });
    expect(response.json()).toMatchObject({
      name: 'Neurea',
      handle: '@ana@social.example',
    });
  });

  it('devuelve el autor y el texto sin interpretar', async () => {
    await publish('<script>alert(1)</script>');
    expect((await page()).items[0]).toMatchObject({
      content: '<script>alert(1)</script>',
      author: { username: 'ana', avatarUrl: null },
    });
  });

  it('enlaza respuestas y rechaza responder a lo que no existe', async () => {
    const root = await publish('raíz');
    const reply = await publish('respuesta', root);
    const thread = (await send('GET', `/api/posts/${reply}`)).json<{
      parent: { id: string };
    }>();
    expect(thread.parent.id).toBe(root);
    expect((await send('GET', `/api/posts/${root}`)).json()).toMatchObject({
      replies: [{ id: reply }],
    });
    const orphan = await send(
      'POST',
      '/api/posts',
      { content: 'x', inReplyToId: '00000000-0000-7000-8000-000000000000' },
      { cookie },
    );
    expect(orphan.statusCode).toBe(400);
  });

  it('al borrar elimina el texto y conserva las respuestas', async () => {
    const root = await publish('secreto');
    const reply = await publish('respuesta', root);
    const remove = () => send('DELETE', `/api/posts/${root}`, undefined, { cookie });

    expect((await remove()).statusCode).toBe(204);
    expect((await remove()).statusCode).toBe(404);
    expect((await send('GET', `/api/posts/${root}`)).statusCode).toBe(410);
    expect((await page()).items.map((item) => item.id)).toEqual([reply]);
    expect((await send('GET', `/api/posts/${reply}`)).json()).toMatchObject({
      parent: { deleted: true },
    });
    const rows = await db.execute(sql`select content from post where id = ${root}`);
    expect(rows[0]).toEqual({ content: '' });
  });

  it('pagina sin duplicados ni huecos, también con fechas iguales', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) ids.push(await publish(`n${i}`));
    await db.execute(sql`update post set created_at = '2026-01-01T00:00:00Z'`);

    const first = await page('?limit=3');
    // Publicar y borrar entre páginas no desplaza las siguientes.
    await publish('nueva');
    await send('DELETE', `/api/posts/${first.items[0]!.id}`, undefined, { cookie });
    const second = await page(`?limit=3&cursor=${first.nextCursor}`);
    const third = await page(`?limit=3&cursor=${second.nextCursor}`);

    const seen = [...first.items, ...second.items, ...third.items].map((p) => p.id);
    expect(seen.toSorted()).toEqual(ids.toSorted());
    expect(third.nextCursor).toBeNull();
  });

  it.each(['?cursor=basura', '?limit=0', '?limit=1000', '/no-es-uuid'])(
    'rechaza %s',
    async (suffix) => {
      expect((await send('GET', `/api/posts${suffix}`)).statusCode).toBe(400);
    },
  );
});

describe('ajustes de la instancia', () => {
  const change = (payload: object, headers: Record<string, string>) =>
    app.inject({ method: 'PATCH', url: '/api/instance', headers, payload });

  it('solo la sesión cambia el nombre y el logotipo', async () => {
    await db.execute(sql`truncate instance_settings`);
    const values = { name: '  Mi   casa ', description: 'Hola' };
    expect((await change(values, { origin: ORIGIN })).statusCode).toBe(401);
    expect((await change(values, { origin: ORIGIN, cookie })).json()).toMatchObject({
      name: 'Mi casa',
      description: 'Hola',
      logoUrl: null,
    });
    expect(
      (await change({ ...values, name: ' ' }, { origin: ORIGIN, cookie })).statusCode,
    ).toBe(400);

    const upload = (data: Buffer) =>
      app.inject({
        method: 'PUT',
        url: '/api/instance/logo',
        headers: { origin: ORIGIN, cookie, 'content-type': 'image/png' },
        payload: data,
      });
    expect((await upload(Buffer.from('<svg/>'))).statusCode).toBe(400);
    const png = await sharp({
      create: { width: 20, height: 20, channels: 3, background: '#0a0' },
    })
      .png()
      .toBuffer();
    const { logoUrl } = (await upload(png)).json<{ logoUrl: string }>();
    const logo = await app.inject({ url: logoUrl });
    expect(logo.headers['content-type']).toBe('image/webp');

    const removed = await send('DELETE', '/api/instance/logo', undefined, { cookie });
    expect(removed.json()).toMatchObject({ name: 'Mi casa', logoUrl: null });
    await db.execute(sql`truncate instance_settings`);
  });
});
