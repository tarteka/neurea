import { createECDH, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const PASSWORD = 'una-contraseña-de-prueba';
const ORIGIN = 'http://localhost:3000';
const REDIRECT = 'oauth2redirect://com.keylesspalace.tusky/';
const { client, db } = createDatabase(testDatabaseUrl());

afterAll(() => client.end());
beforeEach(async () => {
  await db.execute(sql`truncate local_account, remote_account, block, oauth_app, content_filter,
    account_list, client_marker cascade`);
});

interface Json {
  [key: string]: never;
}

async function setup() {
  const api = createTestApi(db, { origin: ORIGIN });
  const app = await createApp({
    production: false,
    appOrigin: ORIGIN,
    checkReadiness: () => Promise.resolve(),
    apiRoutes: api.routes,
    clientRoutes: api.clientRoutes,
  });
  await api.identity.accounts.create('alice', PASSWORD);
  const login = await app.inject({
    method: 'POST',
    url: '/api/session',
    headers: { origin: ORIGIN },
    payload: { username: 'alice', password: PASSWORD },
  });
  const headers = { origin: ORIGIN, cookie: String(login.headers['set-cookie']) };
  const web = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) => app.inject({ method, url: `/api${url}`, headers, ...(payload && { payload }) });
  /** Como una aplicación: formulario, sin cookie ni `Origin`. */
  const form = (url: string, fields: Record<string, string>) =>
    app.inject({
      method: 'POST',
      url,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams(fields).toString(),
    });
  const get = (url: string, token?: string) =>
    app.inject({
      url,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  async function register(scopes = 'read write follow push') {
    const response = await form('/api/v1/apps', {
      client_name: 'Tusky',
      redirect_uris: REDIRECT,
      scopes,
      website: 'https://tusky.app',
    });
    return response.json<{ id: string; client_id: string; client_secret: string }>();
  }

  /** El recorrido entero: la aplicación pide, el dueño acepta y se canjea el código. */
  async function signIn(scope = 'read') {
    const app_ = await register();
    const verifier = 'v'.repeat(50);
    const approved = await web('POST', '/oauth/authorize', {
      response_type: 'code',
      client_id: app_.client_id,
      redirect_uri: REDIRECT,
      scope,
      state: 'xyz',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    const redirect = new URL(approved.json<{ redirect: string }>().redirect);
    const exchange = {
      grant_type: 'authorization_code',
      client_id: app_.client_id,
      client_secret: app_.client_secret,
      redirect_uri: REDIRECT,
      code: redirect.searchParams.get('code')!,
      code_verifier: verifier,
    };
    const token = await form('/oauth/token', exchange);
    return {
      app: app_,
      redirect,
      exchange,
      token: token.json<{ access_token: string }>().access_token,
    };
  }

  return { api, app, web, form, get, register, signIn };
}

const post = async (
  web: Awaited<ReturnType<typeof setup>>['web'],
  body: object,
): Promise<string> => (await web('POST', '/posts', body)).json<{ id: string }>().id;

describe('OAuth para aplicaciones', () => {
  it('autoriza con PKCE y el código sirve una sola vez', async () => {
    const { form, get, signIn } = await setup();
    const { redirect, exchange, token } = await signIn();
    expect(redirect.protocol).toBe('oauth2redirect:');
    expect(redirect.searchParams.get('state')).toBe('xyz');

    const me = await get('/api/v1/accounts/verify_credentials', token);
    expect(me.json()).toMatchObject({ username: 'alice', acct: 'alice' });

    const again = await form('/oauth/token', exchange);
    expect([again.statusCode, again.json<Json>().error]).toEqual([400, 'invalid_grant']);
  });

  it('rechaza direcciones peligrosas, secretos falsos y verificadores que no casan', async () => {
    const { web, form, register } = await setup();
    for (const uri of [
      'javascript:alert(1)',
      'http://malo.example/x',
      'data:text/html,x',
    ]) {
      const refused = await form('/api/v1/apps', {
        client_name: 'x',
        redirect_uris: uri,
      });
      expect(refused.statusCode).toBe(422);
    }
    const app = await register('read');
    const ask = {
      response_type: 'code',
      client_id: app.client_id,
      redirect_uri: REDIRECT,
    };
    // Ni otra dirección de vuelta ni más permisos de los que registró.
    const other = { ...ask, redirect_uri: 'oauth2redirect://otra/' };
    expect((await web('POST', '/oauth/authorize', other)).statusCode).toBe(400);
    expect(
      (await web('POST', '/oauth/authorize', { ...ask, scope: 'write' })).statusCode,
    ).toBe(400);

    const approved = await web('POST', '/oauth/authorize', {
      ...ask,
      code_challenge: 'a'.repeat(43),
      code_challenge_method: 'S256',
    });
    const code = new URL(approved.json<{ redirect: string }>().redirect).searchParams.get(
      'code',
    )!;
    const exchange = {
      grant_type: 'authorization_code',
      client_id: app.client_id,
      redirect_uri: REDIRECT,
      code,
    };
    const wrongSecret = await form('/oauth/token', { ...exchange, client_secret: 'no' });
    expect(wrongSecret.statusCode).toBe(401);
    const noVerifier = await form('/oauth/token', {
      ...exchange,
      client_secret: app.client_secret,
    });
    expect(noVerifier.json<Json>().error).toBe('invalid_grant');
  });

  it('no acumula tokens de aplicación ni se bloquea con el registro lleno', async () => {
    const { form, register, signIn } = await setup();
    const { app } = await signIn();
    const credentials = {
      grant_type: 'client_credentials',
      client_id: app.client_id,
      client_secret: app.client_secret,
    };
    await form('/oauth/token', credentials);
    await form('/oauth/token', credentials);
    const [tokens] = await db.execute(
      sql`select count(*)::int as total from oauth_token where account_id is null`,
    );
    expect(tokens!.total).toBe(1);

    await db.execute(sql`
      insert into oauth_app (name, client_id, client_secret_hash, redirect_uris, scopes)
      select 'relleno', 'relleno-' || n, 'x', '[]'::jsonb, '["read"]'::jsonb
      from generate_series(1, 199) n`);
    expect((await register()).client_id).toBeTruthy();
    const [apps] = await db.execute(sql`select count(*)::int as total from oauth_app`);
    expect(apps!.total).toBe(200);
    // La autorizada sigue ahí.
    expect((await form('/oauth/token', credentials)).statusCode).toBe(200);
  });

  it('acota lo que se puede enviar y registrar sin identificarse', async () => {
    const { app, form } = await setup();
    const fields = { client_name: 'x', redirect_uris: REDIRECT };
    const huge = await form('/api/v1/apps', { ...fields, relleno: 'a'.repeat(20_000) });
    expect(huge.statusCode).toBe(413);
    for (const name of ['Tusky\u202Eexe', 'nulo\0']) {
      const refused = await form('/api/v1/apps', { ...fields, client_name: name });
      expect(refused.statusCode).toBe(422);
    }
    const from = (remoteAddress: string) =>
      app.inject({ method: 'POST', url: '/api/v1/apps', payload: fields, remoteAddress });
    for (let i = 0; i < 5; i += 1) await from('192.0.2.1');
    expect((await from('192.0.2.1')).statusCode).toBe(429);
    expect((await from('192.0.2.2')).statusCode).toBe(200);
  });

  it('solo el dueño con sesión y desde nuestra web puede autorizar', async () => {
    const { app, register } = await setup();
    const { client_id } = await register();
    const payload = { response_type: 'code', client_id, redirect_uri: REDIRECT };
    const url = '/api/oauth/authorize';
    const anonymous = await app.inject({
      method: 'POST',
      url,
      headers: { origin: ORIGIN },
      payload,
    });
    expect(anonymous.statusCode).toBe(401);
    const foreign = await app.inject({
      method: 'POST',
      url,
      headers: { origin: 'https://malo.example' },
      payload,
    });
    expect(foreign.statusCode).toBe(403);
  });

  it('se puede retirar el acceso desde la web, al revocar y al cambiar la contraseña', async () => {
    const { web, form, get, signIn } = await setup();
    const check = async (token: string) =>
      (await get('/api/v1/accounts/verify_credentials', token)).statusCode;

    const first = await signIn();
    const apps = (await web('GET', '/oauth/apps')).json<{
      items: { id: string; name: string }[];
    }>();
    expect(apps.items.map((item) => item.name)).toEqual(['Tusky']);
    await web('DELETE', `/oauth/apps/${apps.items[0]!.id}`);
    expect(await check(first.token)).toBe(401);

    const second = await signIn();
    const { client_id, client_secret } = second.app;
    await form('/oauth/revoke', { client_id, client_secret, token: second.token });
    expect(await check(second.token)).toBe(401);

    const third = await signIn();
    await web('PUT', '/session/password', {
      currentPassword: PASSWORD,
      newPassword: 'otra-contraseña-distinta',
    });
    expect(await check(third.token)).toBe(401);
  });

  it('no deja pasar sin permiso, sin usuario ni con la cookie de la web', async () => {
    const { app, form, get, register, signIn } = await setup();
    const { token } = await signIn('profile');
    expect((await get('/api/v1/accounts/verify_credentials', token)).statusCode).toBe(
      200,
    );
    expect((await get('/api/v1/timelines/home', token)).statusCode).toBe(403);

    const own = await register();
    const credentials = await form('/oauth/token', {
      grant_type: 'client_credentials',
      client_id: own.client_id,
      client_secret: own.client_secret,
    });
    const appToken = credentials.json<{ access_token: string }>().access_token;
    expect((await get('/api/v1/accounts/verify_credentials', appToken)).statusCode).toBe(
      422,
    );

    const login = await app.inject({
      method: 'POST',
      url: '/api/session',
      headers: { origin: ORIGIN },
      payload: { username: 'alice', password: PASSWORD },
    });
    const cookie = String(login.headers['set-cookie']);
    const withCookie = await app.inject({
      url: '/api/v1/timelines/home',
      headers: { cookie },
    });
    expect(withCookie.statusCode).toBe(401);
  });
});

describe('API de lectura', () => {
  interface Status {
    id: string;
    content: string;
    visibility: string;
    spoiler_text: string;
    in_reply_to_id: string | null;
    account: { acct: string };
    reblog: Status | null;
    tags: { name: string }[];
  }

  it('pagina la cronología por identificador, en los dos sentidos', async () => {
    const { web, get, signIn } = await setup();
    const { token } = await signIn();
    for (const content of ['uno', 'dos #cosa', 'tres']) {
      await post(web, { content });
      await new Promise((done) => setTimeout(done, 5));
    }
    const read = async (query: string) => {
      const response = await get(`/api/v1/timelines/home${query}`, token);
      return { response, items: response.json<Status[]>() };
    };

    const first = await read('?limit=2');
    expect(first.items.map((item) => item.content)).toEqual([
      '<p>tres</p>',
      expect.stringContaining('dos'),
    ]);
    expect(first.response.headers.link).toContain(`max_id=${first.items[1]!.id}`);
    // Los identificadores crecen con el tiempo: así los ordenan las aplicaciones.
    expect(first.items[0]!.id > first.items[1]!.id).toBe(true);
    expect(first.items[1]!.tags).toEqual([expect.objectContaining({ name: 'cosa' })]);

    const older = await read(`?max_id=${first.items[1]!.id}`);
    expect(older.items.map((item) => item.content)).toEqual(['<p>uno</p>']);
    const newer = await read(`?min_id=${older.items[0]!.id}&limit=1`);
    expect(newer.items.map((item) => item.id)).toEqual([first.items[1]!.id]);
    expect((await read('?max_id=x')).response.statusCode).toBe(422);
  });

  it('da una publicación, su conversación, el perfil y lo de otros', async () => {
    const { web, get, signIn } = await setup();
    const { token } = await signIn();
    const root = await post(web, {
      content: 'raíz',
      contentWarning: 'aviso',
      visibility: 'followers',
    });
    await post(web, { content: 'respuesta', inReplyToId: root });
    const [bob] = await db.execute(sql`
      insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
      values ('https://remoto.example/bob', 'bob@remoto.example', 'Bob', '<p>Hola</p>',
        'https://remoto.example/@bob', 'https://remoto.example/inbox') returning id`);
    const accountId = bob!.id as string;
    await db.execute(sql`
      insert into following (account_id, follow_uri, state)
      values (${accountId}, 'urn:prueba', 'accepted')`);
    await db.execute(sql`
      insert into remote_post (account_id, uri, content_html, url, created_at)
      values (${accountId}, 'https://remoto.example/1', '<p>de bob</p>',
        'https://remoto.example/1', now())`);

    const home = (await get('/api/v1/timelines/home', token)).json<Status[]>();
    expect(home.map((item) => item.account.acct).sort()).toEqual([
      'alice',
      'alice',
      'bob@remoto.example',
    ]);
    const first = home.find((item) => item.spoiler_text === 'aviso')!;
    expect(first.visibility).toBe('private');

    const single = await get(`/api/v1/statuses/${first.id}`, token);
    expect(single.json<Status>().content).toBe('<p>raíz</p>');
    const context = (await get(`/api/v1/statuses/${first.id}/context`, token)).json<{
      ancestors: Status[];
      descendants: Status[];
    }>();
    expect(context.descendants.map((item) => item.in_reply_to_id)).toEqual([first.id]);

    const theirs = await get(`/api/v1/accounts/${accountId}/statuses`, token);
    expect(theirs.json<Status[]>().map((item) => item.content)).toEqual([
      '<p>de bob</p>',
    ]);
    const relationship = await get(
      `/api/v1/accounts/relationships?id[]=${accountId}`,
      token,
    );
    expect(relationship.json()).toMatchObject([
      { id: accountId, following: true, followed_by: false },
    ]);
    const found = await get('/api/v1/accounts/lookup?acct=bob@remoto.example', token);
    expect(found.json()).toMatchObject({ id: accountId, username: 'bob' });
    expect((await get('/api/v1/statuses/nada', token)).statusCode).toBe(404);
  });

  it('cuenta lo que es la instancia sin pedir permiso', async () => {
    const { get } = await setup();
    expect((await get('/api/v1/instance')).json()).toMatchObject({
      uri: 'localhost:3000',
      configuration: { statuses: { max_characters: 500 } },
    });
    expect((await get('/api/v2/instance')).statusCode).toBe(200);
    const metadata = await get('/.well-known/oauth-authorization-server');
    expect(metadata.json()).toMatchObject({ code_challenge_methods_supported: ['S256'] });
  });
});

describe('API para participar', () => {
  interface Media {
    id: string;
    type: string;
    description: string | null;
    url: string;
  }
  interface Status {
    id: string;
    content: string;
    text?: string;
    visibility: string;
    spoiler_text: string;
    sensitive: boolean;
    in_reply_to_id: string | null;
    favourited: boolean;
    reblogged: boolean;
    reblog: Status | null;
    media_attachments: Media[];
    mentions: { acct: string }[];
    poll: { options: { title: string }[] } | null;
  }

  async function writer() {
    const all = await setup();
    const { token } = await all.signIn('read write follow');
    const send = (
      method: 'POST' | 'PUT' | 'DELETE',
      url: string,
      payload?: object,
      headers: Record<string, string> = {},
    ) =>
      all.app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${token}`, ...headers },
        ...(payload && { payload }),
      });
    /** Como suben las aplicaciones: `multipart/form-data`. */
    async function upload(file: Uint8Array, description?: string) {
      const data = new FormData();
      data.set('file', new Blob([new Uint8Array(file)]), 'foto.png');
      if (description !== undefined) data.set('description', description);
      const encoded = new Response(data);
      return all.app.inject({
        method: 'POST',
        url: '/api/v2/media',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': encoded.headers.get('content-type')!,
        },
        payload: Buffer.from(await encoded.arrayBuffer()),
      });
    }
    return { ...all, token, send, upload };
  }

  async function bob() {
    const [account] = await db.execute(sql`
      insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
      values ('https://remoto.example/bob', 'bob@remoto.example', 'Bob', '',
        'https://remoto.example/@bob', 'https://remoto.example/inbox') returning id`);
    const accountId = account!.id as string;
    const [row] = await db.execute(sql`
      insert into remote_post (account_id, uri, content_html, url, created_at)
      values (${accountId}, 'https://remoto.example/1', '<p>de bob</p>',
        'https://remoto.example/1', now()) returning id,
        (extract(epoch from date_trunc('milliseconds', created_at)) * 1000)::bigint as ms`);
    const postId = `${String(row!.ms)}${(row!.id as string).replaceAll('-', '')}`;
    return { accountId, postId };
  }

  it('fija las propias y las da como fijadas de la cuenta', async () => {
    const { send, app, token } = await writer();
    const read = async <T>(url: string) =>
      (
        await app.inject({ url, headers: { authorization: `Bearer ${token}` } })
      ).json<T>();
    const me = await read<{ id: string }>('/api/v1/accounts/verify_credentials');
    const post = (
      await send('POST', '/api/v1/statuses', { status: 'fija' })
    ).json<Status>();
    const pinned = () => read<Status[]>(`/api/v1/accounts/${me.id}/statuses?pinned=true`);

    const done = await send('POST', `/api/v1/statuses/${post.id}/pin`);
    expect(done.json()).toMatchObject({ id: post.id, pinned: true });
    expect((await pinned()).map((s) => s.id)).toEqual([post.id]);

    await send('POST', `/api/v1/statuses/${post.id}/unpin`);
    expect(await pinned()).toEqual([]);

    const theirs = await bob();
    expect((await send('POST', `/api/v1/statuses/${theirs.postId}/pin`)).statusCode).toBe(
      422,
    );
  });

  it('publica, sin duplicar al reintentar, responde y borra', async () => {
    const { send, form, token, app } = await writer();
    const key = { 'idempotency-key': 'abc' };
    const body = { status: 'hola', visibility: 'private', spoiler_text: 'aviso' };
    const first = (await send('POST', '/api/v1/statuses', body, key)).json<Status>();
    expect(first).toMatchObject({
      content: '<p>hola</p>',
      visibility: 'private',
      spoiler_text: 'aviso',
      sensitive: true,
    });
    const again = (await send('POST', '/api/v1/statuses', body, key)).json<Status>();
    expect(again.id).toBe(first.id);

    const reply = await send('POST', '/api/v1/statuses', {
      status: 'respuesta',
      in_reply_to_id: first.id,
    });
    // Sin indicar visibilidad, la de aquello a lo que se responde.
    expect(reply.json()).toMatchObject({
      in_reply_to_id: first.id,
      visibility: 'private',
    });

    const { postId } = await bob();
    const toBob = await send('POST', '/api/v1/statuses', {
      status: 'qué tal',
      in_reply_to_id: postId,
    });
    expect(toBob.json<Status>().in_reply_to_id).toBe(postId);
    expect(toBob.json<Status>().mentions.map((m) => m.acct)).toEqual([
      'bob@remoto.example',
    ]);

    // También como formulario, y con encuesta.
    const poll = await app.inject({
      method: 'POST',
      url: '/api/v1/statuses',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      payload: 'status=elige&poll[options][]=a&poll[options][]=b&poll[expires_in]=3600',
    });
    expect(poll.json<Status>().poll!.options.map((o) => o.title)).toEqual(['a', 'b']);

    const empty = await send('POST', '/api/v1/statuses', { status: '  ' });
    expect(empty.statusCode).toBe(422);
    const later = await send('POST', '/api/v1/statuses', {
      status: 'x',
      scheduled_at: '2030-01-01T00:00:00Z',
    });
    expect(later.statusCode).toBe(422);

    const removed = await send('DELETE', `/api/v1/statuses/${first.id}`);
    expect(removed.json<Status>().text).toBe('hola');
    expect((await send('DELETE', `/api/v1/statuses/${first.id}`)).statusCode).toBe(404);
    expect((await send('DELETE', `/api/v1/statuses/${postId}`)).statusCode).toBe(404);
    // Sin token no se publica.
    expect((await form('/api/v1/statuses', { status: 'x' })).statusCode).toBe(401);
  });

  it('sube una imagen con su descripción y la publica', async () => {
    const { send, upload } = await writer();
    const png = readFileSync(
      new URL('../../frontend/public/avatar.png', import.meta.url),
    );
    const uploaded = await upload(png, 'un avatar');
    expect(uploaded.statusCode).toBe(200);
    const media = uploaded.json<Media>();
    expect(media).toMatchObject({ type: 'image', description: 'un avatar' });

    await send('PUT', `/api/v1/media/${media.id}`, { description: 'otro texto' });
    const published = await send('POST', '/api/v1/statuses', { media_ids: [media.id] });
    expect(published.json<Status>().media_attachments).toMatchObject([
      { id: media.id, description: 'otro texto' },
    ]);
    expect((await upload(png, 'x'.repeat(1501))).statusCode).toBe(422);
    expect((await upload(new Uint8Array([1, 2, 3]))).statusCode).toBe(422);
  });

  it('marca favorito, republica y sigue', async () => {
    const { send } = await writer();
    const { accountId, postId } = await bob();

    const liked = await send('POST', `/api/v1/statuses/${postId}/favourite`);
    expect(liked.json<Status>().favourited).toBe(true);
    const unliked = await send('POST', `/api/v1/statuses/${postId}/unfavourite`);
    expect(unliked.json<Status>().favourited).toBe(false);

    const boosted = await send('POST', `/api/v1/statuses/${postId}/reblog`);
    expect(boosted.json<Status>().reblog).toMatchObject({ id: postId, reblogged: true });
    const unboosted = await send('POST', `/api/v1/statuses/${postId}/unreblog`);
    expect(unboosted.json<Status>().reblogged).toBe(false);

    const own = (
      await send('POST', '/api/v1/statuses', { status: 'mía' })
    ).json<Status>();
    const self = await send('POST', `/api/v1/statuses/${own.id}/favourite`);
    expect(self.statusCode).toBe(422);

    const followed = await send('POST', `/api/v1/accounts/${accountId}/follow`);
    expect(followed.json()).toMatchObject({ id: accountId, requested: true });
    const left = await send('POST', `/api/v1/accounts/${accountId}/unfollow`);
    expect(left.json()).toMatchObject({ following: false, requested: false });
  });

  it('con permiso de solo lectura no escribe nada', async () => {
    const { app, signIn } = await setup();
    const { token } = await signIn('read');
    const { accountId, postId } = await bob();
    for (const url of [
      '/api/v1/statuses',
      `/api/v1/statuses/${postId}/favourite`,
      `/api/v1/statuses/${postId}/reblog`,
      `/api/v1/accounts/${accountId}/follow`,
      '/api/v2/media',
    ]) {
      const response = await app.inject({
        method: 'POST',
        url,
        headers: { authorization: `Bearer ${token}` },
        payload: { status: 'x' },
      });
      expect([url, response.statusCode]).toEqual([url, 403]);
    }
  });
});

describe('API: avisos, búsqueda, marcadores, encuestas, filtros y listas', () => {
  interface Item {
    id: string;
    type: string;
    content: string;
    account: { id: string; acct: string };
    status?: Item;
    bookmarked: boolean;
    title: string;
  }

  async function user() {
    const all = await setup();
    const { token } = await all.signIn('read write follow');
    const call = (
      method: 'GET' | 'POST' | 'PUT' | 'DELETE',
      url: string,
      payload?: object,
    ) =>
      all.app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${token}` },
        ...(payload && { payload }),
      });
    const [account] = await db.execute(sql`
      insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
      values ('https://remoto.example/bob', 'bob@remoto.example', 'Bob Pérez', '',
        'https://remoto.example/@bob', 'https://remoto.example/inbox') returning id`);
    const bobId = account!.id as string;
    /** Una publicación de Bob; devuelve su identificador en la API y en la base. */
    async function theirs(content: string, poll: object | null = null) {
      const [row] = await db.execute(sql`
        insert into remote_post (account_id, uri, content_html, url, created_at, poll)
        values (${bobId}, ${`https://remoto.example/${content}`}, ${`<p>${content}</p>`},
          'https://remoto.example/x', date_trunc('milliseconds', now()),
          ${poll && JSON.stringify(poll)}::jsonb)
        returning id, (extract(epoch from created_at) * 1000)::bigint as ms`);
      const id = row!.id as string;
      return { id: `${String(row!.ms)}${id.replaceAll('-', '')}`, rowId: id };
    }
    return { ...all, call, bobId, theirs };
  }

  it('entrega las citas dentro de la publicación', async () => {
    const { call, theirs } = await user();
    await theirs('citado');
    const quoting = await theirs('cita');
    await db.execute(sql`
      update remote_post set quote_uri = 'https://remoto.example/citado',
        quote_approved = true where id = ${quoting.rowId}`);
    const read = async () =>
      (await call('GET', `/api/v1/statuses/${quoting.id}`)).json<object>();

    expect(await read()).toMatchObject({
      quote: { state: 'accepted', quoted_status: { content: '<p>citado</p>' } },
    });
    await db.execute(sql`update remote_post set quote_approved = false`);
    expect(await read()).toMatchObject({ quote: null });
  });

  it('da los avisos, los filtra por tipo y los descarta sin perder los contadores', async () => {
    const { call, bobId, theirs } = await user();
    const own = (await call('POST', '/api/v1/statuses', { status: 'mía' })).json<Item>();
    const [row] = await db.execute(sql`select id from post`);
    const mention = await theirs('hola');
    await db.execute(sql`
      insert into notification (kind, account_id, post_id, remote_post_id, created_at) values
        ('favourite', ${bobId}, ${row!.id as string}, null, now() - interval '1 minute'),
        ('mention', ${bobId}, null, ${mention.rowId}, now())`);
    const read = async (query = '') =>
      (await call('GET', `/api/v1/notifications${query}`)).json<Item[]>();

    const all = await read();
    expect(all.map((item) => item.type)).toEqual(['mention', 'favourite']);
    expect(all[0]!.status!.content).toBe('<p>hola</p>');
    expect(all[1]!.status!.id).toBe(own.id);
    expect((await read('?types[]=favourite')).map((i) => i.type)).toEqual(['favourite']);
    expect((await read('?exclude_types[]=favourite')).map((i) => i.type)).toEqual([
      'mention',
    ]);
    const count = async () =>
      (await call('GET', '/api/v1/notifications/unread_count')).json<{ count: number }>()
        .count;
    expect(await count()).toBe(2);
    const marked = await call('POST', '/api/v1/markers', {
      notifications: { last_read_id: all[1]!.id },
    });
    expect(marked.json()).toMatchObject({
      notifications: { last_read_id: all[1]!.id, version: 1 },
    });
    expect(await count()).toBe(1);

    await call('POST', `/api/v1/notifications/${all[1]!.id}/dismiss`);
    expect((await read()).map((item) => item.type)).toEqual(['mention']);
    await call('POST', '/api/v1/notifications/clear');
    expect(await read()).toEqual([]);
    const after = await call('GET', `/api/v1/statuses/${own.id}`);
    expect(after.json()).toMatchObject({ favourites_count: 1 });
  });

  it('acepta o rechaza solicitudes, y no sirve para expulsar a quien ya sigue', async () => {
    const { call, bobId } = await user();
    await db.execute(sql`
      insert into follower (actor_uri, inbox_uri, state)
      values ('https://remoto.example/bob', 'https://remoto.example/inbox', 'pending')`);
    await db.execute(
      sql`insert into notification (kind, account_id) values ('follow', ${bobId})`,
    );
    const pending = await call('GET', '/api/v1/follow_requests');
    expect(pending.json<Item[]>().map((item) => item.id)).toEqual([bobId]);
    const notices = await call('GET', '/api/v1/notifications');
    expect(notices.json<Item[]>()[0]!.type).toBe('follow_request');

    const yes = await call('POST', `/api/v1/follow_requests/${bobId}/authorize`);
    expect(yes.json()).toMatchObject({ followed_by: true, requested_by: false });
    const no = await call('POST', `/api/v1/follow_requests/${bobId}/reject`);
    expect(no.statusCode).toBe(404);
  });

  it('no enseña publicaciones a quien solo puede buscar', async () => {
    const { app, signIn } = await setup();
    const owner = await signIn('read write');
    await app.inject({
      method: 'POST',
      url: '/api/v1/statuses',
      headers: { authorization: `Bearer ${owner.token}` },
      payload: { status: 'un secreto', visibility: 'private' },
    });
    const search = async (token: string) =>
      (
        await app.inject({
          url: '/api/v2/search?q=secreto',
          headers: { authorization: `Bearer ${token}` },
        })
      ).json<{ statuses: unknown[] }>().statuses;

    expect(await search((await signIn('read:search')).token)).toEqual([]);
    expect(await search(owner.token)).toHaveLength(1);
  });

  it('busca, guarda marcadores y vota', async () => {
    const { call, bobId, theirs } = await user();
    await call('POST', '/api/v1/statuses', { status: 'un gato #felino' });
    const found = async (query: string) =>
      (await call('GET', `/api/v2/search?${query}`)).json<{
        accounts: Item[];
        statuses: Item[];
        hashtags: { name: string }[];
      }>();
    expect((await found('q=gato')).statuses).toHaveLength(1);
    expect((await found('q=%23felino&type=hashtags')).hashtags).toMatchObject([
      { name: 'felino' },
    ]);
    expect((await found('q=p%C3%A9rez')).accounts.map((a) => a.id)).toEqual([bobId]);
    // Los comodines son texto, y sin seguirle no sale entre las seguidas.
    expect((await found('q=%25')).accounts).toEqual([]);
    expect((await found('q=bob&following=true')).accounts).toEqual([]);

    const post = await theirs('encuesta', {
      options: [
        { name: 'sí', votes: 1 },
        { name: 'no', votes: 0 },
      ],
      multiple: false,
      expiresAt: '2099-01-01T00:00:00Z',
      closed: false,
      voters: 1,
    });
    const saved = await call('POST', `/api/v1/statuses/${post.id}/bookmark`);
    expect(saved.json<Item>().bookmarked).toBe(true);
    const bookmarks = await call('GET', '/api/v1/bookmarks');
    expect(bookmarks.json<Item[]>().map((item) => item.id)).toEqual([post.id]);
    expect(bookmarks.headers.link).toContain('rel="next"');
    await call('POST', `/api/v1/statuses/${post.id}/unbookmark`);
    expect((await call('GET', '/api/v1/bookmarks')).json()).toEqual([]);

    await call('POST', `/api/v1/statuses/${post.id}/favourite`);
    const liked = await call('GET', '/api/v1/favourites');
    expect(liked.json<Item[]>().map((item) => item.id)).toEqual([post.id]);
    await call('POST', `/api/v1/statuses/${post.id}/unfavourite`);
    expect((await call('GET', '/api/v1/favourites')).json()).toEqual([]);

    const vote = await call('POST', `/api/v1/polls/${post.id}/votes`, { choices: ['1'] });
    expect(vote.json()).toMatchObject({ voted: true, own_votes: [1] });
    const twice = await call('POST', `/api/v1/polls/${post.id}/votes`, { choices: [0] });
    expect(twice.statusCode).toBe(422);
  });

  it('crea, cambia y borra filtros', async () => {
    const { call, theirs } = await user();
    const post = await theirs('spoiler del final');
    const created = await call('POST', '/api/v2/filters', {
      title: 'Series',
      context: ['home'],
      filter_action: 'warn',
      keywords_attributes: [{ keyword: 'Spoiler', whole_word: true }],
    });
    const { id } = created.json<Item>();
    expect(created.json()).toMatchObject({ title: 'spoiler', filter_action: 'warn' });
    const filtered = await call('GET', `/api/v1/statuses/${post.id}`);
    expect(filtered.json()).toMatchObject({
      filtered: [{ keyword_matches: ['spoiler'] }],
    });

    await call('PUT', `/api/v2/filters/${id}`, { filter_action: 'hide' });
    await call('PUT', `/api/v2/filters/keywords/${id}`, { keyword: 'final' });
    const list = await call('GET', '/api/v2/filters');
    expect(list.json()).toMatchObject([{ id, title: 'final', filter_action: 'hide' }]);

    const temporary = await call('POST', '/api/v2/filters', {
      title: 'x',
      expires_in: 3600,
    });
    expect(temporary.statusCode).toBe(422);
    await call('DELETE', `/api/v2/filters/${id}`);
    expect((await call('GET', '/api/v2/filters')).json()).toEqual([]);
  });

  it('crea, renombra y llena listas solo con cuentas seguidas', async () => {
    const { call, bobId } = await user();
    const list = (await call('POST', '/api/v1/lists', { title: 'Amigos' })).json<Item>();
    const members = `/api/v1/lists/${list.id}/accounts`;
    const early = await call('POST', members, { account_ids: [bobId] });
    expect(early.statusCode).toBe(422);

    await db.execute(sql`
      insert into following (account_id, follow_uri, state)
      values (${bobId}, 'urn:prueba', 'accepted')`);
    await call('POST', members, { account_ids: [bobId] });
    expect((await call('GET', members)).json<Item[]>().map((a) => a.id)).toEqual([bobId]);
    const within = await call('GET', `/api/v1/accounts/${bobId}/lists`);
    expect(within.json<Item[]>().map((item) => item.id)).toEqual([list.id]);

    const renamed = await call('PUT', `/api/v1/lists/${list.id}`, { title: 'Gente' });
    expect(renamed.json()).toMatchObject({ title: 'Gente' });
    await call('DELETE', `${members}?account_ids[]=${bobId}`);
    expect((await call('GET', members)).json()).toEqual([]);
    await call('DELETE', `/api/v1/lists/${list.id}`);
    expect((await call('GET', `/api/v1/lists/${list.id}`)).statusCode).toBe(404);
  });
});

describe('API: avisos push', () => {
  const p256dh = createECDH('prime256v1').generateKeys().toString('base64url');
  const secret = Buffer.alloc(16, 7).toString('base64url');
  const PATH = '/api/v1/push/subscription';

  it('exige el permiso push y guarda, cambia y borra la suscripción', async () => {
    const { app, signIn } = await setup();
    const without = await signIn('read');
    const { token } = await signIn('read push');
    const auth = { authorization: `Bearer ${token}` };
    const denied = await app.inject({
      url: PATH,
      headers: { authorization: `Bearer ${without.token}` },
    });
    expect(denied.statusCode).toBe(403);
    expect((await app.inject({ url: PATH, headers: auth })).statusCode).toBe(404);

    // Como la manda Tusky: un formulario.
    const created = await app.inject({
      method: 'POST',
      url: PATH,
      headers: { ...auth, 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        'subscription[endpoint]': 'https://push.example/uno',
        'subscription[keys][p256dh]': p256dh,
        'subscription[keys][auth]': secret,
        'data[alerts][mention]': 'true',
        'data[alerts][favourite]': 'false',
      }).toString(),
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      endpoint: 'https://push.example/uno',
      standard: false,
      policy: 'all',
      alerts: { mention: true, favourite: false, follow: false },
    });
    const { server_key } = created.json<{ server_key: string }>();
    const instance = await app.inject({ url: '/api/v2/instance' });
    expect(instance.json()).toMatchObject({
      configuration: { vapid: { public_key: server_key } },
    });

    const changed = await app.inject({
      method: 'PUT',
      url: PATH,
      headers: auth,
      payload: { data: { alerts: { follow: true }, policy: 'followed' } },
    });
    expect(changed.json()).toMatchObject({
      policy: 'followed',
      alerts: { mention: false, follow: true },
    });

    const bad = await app.inject({
      method: 'POST',
      url: PATH,
      headers: auth,
      payload: {
        subscription: {
          endpoint: 'https://push.example/dos',
          keys: { p256dh: 'AAAAAAAAAAAA', auth: secret },
        },
      },
    });
    expect(bad.statusCode).toBe(422);
    await app.inject({ method: 'DELETE', url: PATH, headers: auth });
    expect((await app.inject({ url: PATH, headers: auth })).statusCode).toBe(404);
  });
});

describe('API: emoticonos propios fuera del texto', () => {
  it('acompañan al nombre y al aviso de contenido', async () => {
    const { app, signIn } = await setup();
    await db.execute(sql`truncate custom_emoji`);
    await db.execute(sql`insert into custom_emoji (shortcode, image)
      values ('ikurrina', decode('00', 'hex')), ('otro', decode('00', 'hex'))`);
    await db.execute(sql`update local_account set display_name = 'Ana :ikurrina:'`);
    const { token } = await signIn('read write');
    const headers = { authorization: `Bearer ${token}` };
    const made = await app.inject({
      method: 'POST',
      url: '/api/v1/statuses',
      headers,
      payload: { status: 'hola', spoiler_text: ':otro:' },
    });
    expect(made.json()).toMatchObject({
      emojis: [{ shortcode: 'otro' }],
      account: { emojis: [{ shortcode: 'ikurrina' }] },
    });
    await db.execute(sql`truncate custom_emoji`);
  });
});

describe('API: seguidores y seguidos', () => {
  it('lista los propios por páginas y deja vacíos los ajenos', async () => {
    const { app, signIn } = await setup();
    const { token } = await signIn('read');
    const headers = { authorization: `Bearer ${token}` };
    const get = (url: string) => app.inject({ url, headers });
    for (const name of ['uno', 'dos']) {
      const uri = `https://remoto.example/${name}`;
      await db.execute(sql`
        with account as (
          insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
          values (${uri}, ${`${name}@remoto.example`}, ${name}, '', ${uri}, ${uri})
          returning id
        )
        insert into following (account_id, follow_uri, state)
        select id, ${uri}, 'accepted' from account`);
      await db.execute(sql`
        insert into follower (actor_uri, inbox_uri) values (${uri}, ${uri})`);
    }
    const me = (await get('/api/v1/accounts/verify_credentials')).json<{ id: string }>();
    for (const kind of ['followers', 'following']) {
      const first = await get(`/api/v1/accounts/${me.id}/${kind}?limit=1`);
      expect(first.json()).toHaveLength(1);
      const next = /<([^>]+)>; rel="next"/.exec(String(first.headers.link))![1]!;
      const second = await get(next.replace(ORIGIN, ''));
      expect(second.json()).toHaveLength(1);
      expect(second.json()).not.toEqual(first.json());
      expect(second.headers.link).toBeUndefined();
    }
    const [other] = first(await get(`/api/v1/accounts/${me.id}/following`));
    expect((await get(`/api/v1/accounts/${other!.id}/followers`)).json()).toEqual([]);
  });
});
const first = (response: { json<T>(): T }) => response.json<{ id: string }[]>();

describe('API: mensajes y listas que piden las aplicaciones', () => {
  it('agrupa los mensajes por persona y no deja rutas sin responder', async () => {
    const { app, signIn } = await setup();
    const { token } = await signIn('read write');
    const headers = { authorization: `Bearer ${token}` };
    const get = (url: string) => app.inject({ url, headers });
    const uri = 'https://remoto.example/bob';
    await db.execute(sql`
      with account as (
        insert into remote_account (actor_uri, handle, display_name, bio_html, url, inbox_uri)
        values (${uri}, 'bob@remoto.example', 'Bob', '', ${uri}, ${uri}) returning id
      )
      insert into remote_post (account_id, uri, content_html, url, created_at, visibility)
      select id, ${uri} || n, '<p>hola ' || n || '</p>', ${uri},
        date_trunc('milliseconds', now()) - (3 - n) * interval '1 minute', 'direct'
      from account, generate_series(1, 2) n`);
    const list = (await get('/api/v1/conversations')).json<object[]>();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      accounts: [{ acct: 'bob@remoto.example' }],
      last_status: { content: '<p>hola 2</p>', visibility: 'direct' },
    });
    for (const path of ['announcements', 'trends/tags', 'custom_emojis', 'markers']) {
      expect((await get(`/api/v1/${path}`)).statusCode).toBe(200);
    }
  });
});
