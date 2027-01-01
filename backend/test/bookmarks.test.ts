import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const PASSWORD = 'una-contraseña-de-prueba';
const ORIGIN = 'http://localhost:3000';
const { client, db } = createDatabase(testDatabaseUrl());

afterAll(() => client.end());
beforeEach(async () => {
  await db.execute(sql`truncate local_account, remote_account, block cascade`);
});

interface Page {
  items: { id: string; postId?: string; bookmarked: boolean }[];
  nextCursor: string | null;
}

async function setup() {
  const api = createTestApi(db, {
    origin: ORIGIN,
    kv: new MemoryKvStore(),
    queue: new InProcessMessageQueue(),
  });
  const app = await createApp({
    production: false,
    appOrigin: ORIGIN,
    checkReadiness: () => Promise.resolve(),
    apiRoutes: api.routes,
  });
  await api.identity.accounts.create('alice', PASSWORD);
  const login = await app.inject({
    method: 'POST',
    url: '/api/session',
    headers: { origin: ORIGIN },
    payload: { username: 'alice', password: PASSWORD },
  });
  const headers = { origin: ORIGIN, cookie: String(login.headers['set-cookie']) };
  return {
    api,
    call: (method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object) =>
      app.inject({ method, url: `/api${url}`, headers, ...(payload && { payload }) }),
    anonymous: (url: string) => app.inject({ url: `/api${url}` }),
  };
}

/** Una publicación de otro servidor, ya recibida hace `days` días. */
async function remote(days: number): Promise<string> {
  // El identificador lleva la fecha de llegada, que es la que mira la limpieza.
  const [account] = await db.execute(sql`
    insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
    values ('https://remoto.example/bob', 'bob@remoto.example', 'Bob', '',
      'https://remoto.example/@bob', 'https://remoto.example/inbox')
    returning id`);
  const time = (Date.now() - days * 86_400_000).toString(16).padStart(12, '0');
  const id = `${time.slice(0, 8)}-${time.slice(8)}-7000-8000-000000000001`;
  await db.execute(sql`
    insert into remote_post (id, account_id, uri, content_html, url, created_at)
    values (${id}, ${account!['id']}, 'https://remoto.example/1', '<p>hola</p>',
      'https://remoto.example/1', now())`);
  return id;
}

describe('marcadores', () => {
  it('guarda publicaciones propias y remotas, las pagina y las quita', async () => {
    const { call, anonymous } = await setup();
    const own = (await call('POST', '/posts', { content: 'mía' })).json<{ id: string }>();
    const other = await remote(1);

    expect((await call('PUT', `/posts/${own.id}/bookmark`)).statusCode).toBe(204);
    expect((await call('PUT', `/posts/${own.id}/bookmark`)).statusCode).toBe(204);
    expect((await call('PUT', `/remote-posts/${other}/bookmark`)).statusCode).toBe(204);

    const first = (await call('GET', '/bookmarks?limit=1')).json<Page>();
    expect(first.items).toMatchObject([{ postId: other, bookmarked: true }]);
    const second = (
      await call('GET', `/bookmarks?limit=1&cursor=${first.nextCursor}`)
    ).json<Page>();
    expect(second).toMatchObject({
      items: [{ id: own.id, bookmarked: true }],
      nextCursor: null,
    });
    expect((await call('GET', '/timeline')).json<Page>().items).toMatchObject([
      { id: own.id, bookmarked: true },
    ]);

    await call('DELETE', `/remote-posts/${other}/bookmark`);
    await call('DELETE', `/posts/${own.id}`);
    expect((await call('GET', '/bookmarks')).json<Page>().items).toEqual([]);
    expect((await anonymous('/bookmarks')).statusCode).toBe(401);
    expect((await call('PUT', `/posts/${crypto.randomUUID()}/bookmark`)).statusCode).toBe(
      404,
    );
  });

  it('la limpieza conserva lo guardado', async () => {
    const { api, call } = await setup();
    const id = await remote(200);
    await call('PUT', `/remote-posts/${id}/bookmark`);
    expect(await api.pruneRemotePosts()).toBe(0);
    await call('DELETE', `/remote-posts/${id}/bookmark`);
    expect(await api.pruneRemotePosts()).toBe(1);
  });
});
