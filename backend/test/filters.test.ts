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
  await db.execute(
    sql`truncate local_account, remote_account, block, content_filter cascade`,
  );
});

interface Filters {
  items: { id: string; phrase: string; action: string }[];
}
interface Page {
  items: { filtered?: { phrase: string; action: string } | null }[];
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
  return (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url: `/api${url}`, headers, ...(payload && { payload }) });
}

async function receive(html: string) {
  await db.execute(sql`
    with author as (
      insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
      values ('https://remoto.example/bob', 'bob@remoto.example', 'Bob', '',
        'https://remoto.example/@bob', 'https://remoto.example/inbox')
      returning id
    )
    insert into remote_post (account_id, uri, content_html, url, created_at)
    select id, 'https://remoto.example/1', ${html}, 'https://remoto.example/1', now()
    from author`);
}

describe('filtros', () => {
  it('marca lo ajeno que coincide y deja de hacerlo al quitar el filtro', async () => {
    const call = await setup();
    await receive('<p>Un <a href="#">#<span>Spoiler</span></a> enorme</p>');
    await call('POST', '/posts', { content: 'mi #spoiler' });

    const added = await call('POST', '/filters', {
      phrase: '  #SPOILER ',
      action: 'warn',
    });
    await call('POST', '/filters', { phrase: '#spoiler', action: 'hide' });
    const { items } = (await call('GET', '/filters')).json<Filters>();
    expect(items).toMatchObject([{ phrase: '#spoiler', action: 'hide' }]);
    expect(added.statusCode).toBe(200);

    const page = (await call('GET', '/timeline/federated')).json<Page>();
    expect(page.items.map((item) => item.filtered ?? null)).toEqual([
      null,
      { phrase: '#spoiler', action: 'hide' },
    ]);

    await call('DELETE', `/filters/${items[0]!.id}`);
    expect((await call('GET', '/timeline/federated')).body).not.toContain('"phrase"');
    expect(
      (await call('POST', '/filters', { phrase: '  ', action: 'warn' })).json(),
    ).toMatchObject({ code: 'filter_length' });
  });
});
