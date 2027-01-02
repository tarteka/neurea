import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import {
  Add,
  Announce,
  Create,
  Delete,
  Follow,
  Like,
  Mention,
  Accept,
  QuoteRequest,
  Reject,
  Remove,
  Note,
  PUBLIC_COLLECTION,
  Undo,
  Update,
} from '@fedify/vocab';
import { createECDH } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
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
let remote: Remote;
/** Un tercer servidor, para publicaciones republicadas por bob. */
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
    sql`truncate local_account, follower, remote_account, block, relay, oauth_app cascade`,
  );
  for (const server of [remote, other]) {
    server.received.length = 0;
    server.state.requests = 0;
  }
});
afterEach(async () => {
  await stop();
});

interface Entry {
  kind: 'local' | 'remote';
  id: string;
  postId: string;
  contentHtml: string;
  liked: boolean;
  boosted: boolean;
  author: { handle: string };
  boostedBy?: { handle: string };
}
interface Notice {
  id: string;
  kind: string;
  read: boolean;
  account: { id: string; handle: string };
  post: { kind: string; id: string } | null;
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

  const request = async <T>(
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
  const actorId = new URL(`${origin}/users/${id}`);
  const me = { actorId, inbox: new URL(`${origin}/inbox`) };

  const find = async (server: Remote) =>
    (
      await request<{ id: string }>(
        'GET',
        `/api/accounts/search?q=${encodeURIComponent(server.actorUri.href)}`,
      )
    ).body.id;
  const timeline = async () =>
    (await request<{ items: Entry[] }>('GET', '/api/timeline')).body.items;
  const notices = async () =>
    (await request<{ items: Notice[] }>('GET', '/api/notifications')).body.items;
  const publish = async (content: string) =>
    (await request<{ id: string }>('POST', '/api/posts', { content })).body.id;
  const followBob = async () => {
    const bob = await find(remote);
    await request('PUT', `/api/accounts/${bob}/follow`);
    await until(async () => {
      const { body } = await request<{ following: string }>(
        'GET',
        `/api/accounts/${bob}`,
      );
      return body.following === 'accepted';
    });
    return bob;
  };

  return { app, origin, request, me, find, timeline, notices, publish, followBob };
}

type Instance = Awaited<ReturnType<typeof setup>>;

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

const settle = () => new Promise((resolve) => setTimeout(resolve, 500));
async function deliver(instance: Instance, activity: Parameters<Remote['send']>[1]) {
  await remote.send(instance.me, activity);
  await settle();
}
const receivedOf = (server: Remote, type: new (...args: never[]) => object) =>
  server.received.filter((activity) => activity instanceof type);
const noteUri = (instance: Instance, id: string) =>
  new URL(`${instance.me.actorId.href}/posts/${id}`);

describe('menciones', () => {
  it('enlaza la mención y la entrega aunque no nos siga', async () => {
    const instance = await setup();
    await instance.find(remote);
    const host = new URL(remote.origin).host;
    const id = await instance.publish(`hola @bob@${host} https://a.example`);

    await until(() => receivedOf(remote, Create).length === 1);
    const note = await (receivedOf(remote, Create)[0] as Create).getObject();
    expect(String((note as Note).content)).toContain('class="u-url mention">@<span>bob');
    expect(String((note as Note).content)).toContain('href="https://a.example"');
    expect((note as Note).ccIds.map(String)).toContain(remote.actorUri.href);

    const stored = await fetch(noteUri(instance, id), {
      headers: { accept: 'application/activity+json' },
    });
    expect(await stored.text()).toContain('"Mention"');
  });

  it('avisa cuando nos mencionan sin seguir a nadie', async () => {
    const instance = await setup();
    const note = remote.note('m1', '<p>hola ana</p>', { mention: instance.me.actorId });
    await deliver(instance, wrap(Create, note));
    await deliver(instance, wrap(Create, note));
    expect(await instance.notices()).toMatchObject([
      { kind: 'mention', read: false, post: { kind: 'remote' } },
    ]);
    // No la seguimos: no entra en el inicio.
    expect(await instance.timeline()).toHaveLength(0);
  });
});

describe('avisos push a una aplicación', () => {
  it('avisa al móvil con el cifrado que espera', async () => {
    const instance = await setup();
    const received: IncomingHttpHeaders[] = [];
    const distributor = createServer((request, response) => {
      received.push(request.headers);
      request.resume();
      response.writeHead(201).end();
    });
    await new Promise<void>((resolve) => distributor.listen(0, '127.0.0.1', resolve));
    const { port } = distributor.address() as AddressInfo;
    const key = createECDH('prime256v1').generateKeys().toString('base64url');
    await db.execute(sql`
      with app as (
        insert into oauth_app (name, client_id, client_secret_hash, redirect_uris, scopes)
        values ('x', 'x', 'x', '[]'::jsonb, '["push"]'::jsonb) returning id
      ), token as (
        insert into oauth_token (token_hash, app_id, account_id, scopes)
        select 'huella', app.id, local_account.id, '["push"]'::jsonb
        from app, local_account returning token_hash
      )
      insert into app_push_subscription (token_hash, endpoint, p256dh, auth, alerts)
      select token_hash, ${`http://127.0.0.1:${port}/aviso`}, ${key},
        ${Buffer.alloc(16, 7).toString('base64url')}, '["mention"]'::jsonb
      from token`);

    const note = remote.note('p1', '<p>hola ana</p>', { mention: instance.me.actorId });
    await deliver(instance, wrap(Create, note));
    await until(() => received.length === 1);
    distributor.close();
    expect(received[0]).toMatchObject({ 'content-encoding': 'aesgcm' });
    expect(received[0]!.authorization).toMatch(/^WebPush /);
    expect(received[0]!['crypto-key']).toContain('p256ecdsa=');
  });
});

describe('favoritos y republicaciones', () => {
  it('envía y deshace los nuestros', async () => {
    const instance = await setup();
    await instance.followBob();
    await deliver(instance, wrap(Create, remote.note('r1', 'para reaccionar')));
    const [entry] = await instance.timeline();
    const url = `/api/remote-posts/${entry!.postId}`;

    for (const kind of ['like', 'boost']) {
      expect((await instance.request('PUT', `${url}/${kind}`)).status).toBe(204);
      await instance.request('PUT', `${url}/${kind}`);
    }
    await until(() => receivedOf(remote, Announce).length >= 1);
    await settle();
    expect(receivedOf(remote, Like)).toHaveLength(1);
    expect((await instance.timeline())[0]).toMatchObject({ liked: true, boosted: true });

    await instance.request('DELETE', `${url}/like`);
    await instance.request('DELETE', `${url}/boost`);
    await until(() => receivedOf(remote, Undo).length === 2);
    expect((await instance.timeline())[0]).toMatchObject({
      liked: false,
      boosted: false,
    });
  });

  it('avisa de los que recibimos y los retira al deshacerlos', async () => {
    const instance = await setup();
    const id = await instance.publish('mía');
    const like = wrap(Like, noteUri(instance, id));
    const announce = wrap(Announce, noteUri(instance, id));
    await deliver(instance, like);
    await deliver(instance, announce);
    const kinds = async () => (await instance.notices()).map((n) => n.kind).sort();
    expect(await kinds()).toEqual(['boost', 'favourite']);
    expect((await instance.notices())[0]?.post).toMatchObject({ kind: 'local', id });

    const unread = () =>
      instance.request<{ count: number }>('GET', '/api/notifications/unread');
    expect((await unread()).body.count).toBe(2);
    await instance.request('POST', '/api/notifications/read');
    expect((await unread()).body.count).toBe(0);

    await deliver(instance, wrap(Undo, like));
    await deliver(instance, wrap(Undo, announce));
    expect(await kinds()).toEqual([]);
  });

  it('borra avisos sin que dejen de contar', async () => {
    const instance = await setup();
    const id = await instance.publish('mía');
    await deliver(instance, wrap(Like, noteUri(instance, id)));
    await deliver(instance, wrap(Announce, noteUri(instance, id)));
    const [first] = await instance.notices();

    await instance.request('DELETE', `/api/notifications/${first!.id}`);
    expect(await instance.notices()).toHaveLength(1);
    await instance.request('DELETE', '/api/notifications');
    expect(await instance.notices()).toEqual([]);
    expect((await instance.timeline())[0]).toMatchObject({ favourites: 1, boosts: 1 });

    // Lo borrado no vuelve: ni si se repite el envío ni al llegar otro aviso.
    await deliver(instance, wrap(Like, noteUri(instance, id)));
    expect(await instance.notices()).toEqual([]);
    const other = await instance.publish('otra');
    await deliver(instance, wrap(Like, noteUri(instance, other)));
    expect(await instance.notices()).toMatchObject([{ post: { id: other } }]);
  });

  it('muestra lo que republica alguien a quien seguimos', async () => {
    const instance = await setup();
    await instance.followBob();
    const note = other.note('o1', '<p>de fuera<script>x</script></p>');
    const announce = wrap(Announce, note.id);
    await deliver(instance, announce);
    expect(await instance.timeline()).toMatchObject([
      {
        contentHtml: '<p>de fuera</p>',
        boostedBy: { handle: expect.any(String) as string },
      },
    ]);
    await deliver(instance, wrap(Undo, announce));
    expect(await instance.timeline()).toHaveLength(0);
  });
});

describe('republicaciones', () => {
  // La publicación de otro servidor que viene dentro del aviso no es de fiar.
  const forged = () =>
    new Note({
      id: new URL(`${other.origin}/notes/f1`),
      attribution: other.actorUri,
      to: PUBLIC_COLLECTION,
      content: '<p>inventado</p>',
    });

  it('usa la del servidor de su autor, no la que trae quien republica', async () => {
    const instance = await setup();
    await instance.followBob();
    const sent = forged();
    other.note('f1', '<p>auténtico</p>');
    await deliver(instance, wrap(Announce, sent));
    expect(await instance.timeline()).toMatchObject([
      { contentHtml: '<p>auténtico</p>' },
    ]);
  });

  it('no guarda nada si su autor no la tiene', async () => {
    const instance = await setup();
    await instance.followBob();
    const sent = new Note({
      id: new URL(`${other.origin}/notes/no-existe`),
      attribution: other.actorUri,
      to: PUBLIC_COLLECTION,
      content: '<p>inventado</p>',
    });
    await deliver(instance, wrap(Announce, sent));
    expect(await instance.timeline()).toEqual([]);
  });
});

describe('borrados', () => {
  // En el mismo servidor que bob, pero otra cuenta.
  const alice = () => new URL(`${remote.origin}/users/alice`);

  it('solo su autor puede borrar una publicación que aún no ha llegado', async () => {
    const instance = await setup();
    await instance.followBob();
    // A alice no la seguimos: su publicación llega porque nos menciona.
    const victim = remote.note('v1', 'de alice', {
      attribution: alice(),
      mention: instance.me.actorId,
    });
    // bob intenta borrarla antes de que llegue.
    await deliver(instance, wrap(Delete, victim.id!));
    await remote.send(
      instance.me,
      new Create({
        id: new URL(`${remote.origin}/activities/v1`),
        actor: alice(),
        object: victim,
        to: PUBLIC_COLLECTION,
      }),
      'alice',
    );
    await settle();
    const [row] = await db.execute(
      sql`select a.actor_uri, p.deleted_at from remote_post p
          join remote_account a on a.id = p.account_id`,
    );
    expect(row).toMatchObject({ actor_uri: alice().href, deleted_at: null });
  });

  it('atiende los borrados de una cuenta bloqueada', async () => {
    const instance = await setup();
    const bob = await instance.followBob();
    const note = remote.note('b1', 'antes');
    await deliver(instance, wrap(Create, note));
    await instance.request('POST', '/api/blocks', { accountId: bob });

    await deliver(instance, wrap(Delete, note.id!));
    const [row] = await db.execute(sql`select content_html, deleted_at from remote_post`);
    expect(row!.content_html).toBe('');
    expect(row!.deleted_at).not.toBeNull();
  });
});

describe('actualizar desde el origen', () => {
  it('trae lo que se ha editado sin avisarnos', async () => {
    const instance = await setup();
    await instance.followBob();
    const note = other.note('e1', '<p>antes</p>');
    await deliver(instance, wrap(Announce, note.id));
    const [entry] = (
      await instance.request<{ items: { postId: string }[] }>('GET', '/api/timeline')
    ).body.items;

    other.note('e1', '<p>después</p>');
    const path = `/api/remote-posts/${entry!.postId}/refresh`;
    expect((await instance.request('POST', path)).body).toMatchObject({
      contentHtml: '<p>después</p>',
    });
    expect(await instance.timeline()).toMatchObject([{ contentHtml: '<p>después</p>' }]);
  });
});

describe('citas', () => {
  interface Quoting {
    postId: string;
    contentHtml: string;
    quote: { state: string; post?: { contentHtml: string } } | null;
  }
  const quoting = async (instance: Instance) =>
    (await instance.request<{ items: Quoting[] }>('GET', '/api/timeline')).body.items[0]!;

  /** bob, a quien seguimos, cita algo de la cuenta del otro servidor. */
  async function setupQuote(id: string) {
    const instance = await setup();
    await instance.followBob();
    const target = other.note(`t-${id}`, '<p>lo citado</p>');
    const uri = new URL(`${remote.origin}/notes/${id}`);
    return { instance, target, uri };
  }

  it('enseña lo citado cuando su autor da permiso, hasta que lo retira', async () => {
    const { instance, target, uri } = await setupQuote('c1');
    const permission = other.stamp('c1', uri, target.id!);
    const note = remote.note('c1', 'ay no', {
      quote: target.id!,
      quoteAuthorization: permission,
    });
    await deliver(instance, wrap(Create, note));
    expect((await quoting(instance)).quote).toMatchObject({
      state: 'accepted',
      post: { contentHtml: '<p>lo citado</p>' },
    });

    await other.send(
      instance.me,
      new Delete({
        id: new URL(`${other.origin}/activities/revoke-c1`),
        actor: other.actorUri,
        object: permission,
      }),
    );
    await settle();
    expect((await quoting(instance)).quote).toBeNull();
  });

  it('no la enseña sin permiso, ni con uno dado para otra publicación', async () => {
    const { instance, target } = await setupQuote('c2');
    await deliver(
      instance,
      wrap(Create, remote.note('c2', 'sin permiso', { quote: target.id! })),
    );
    expect((await quoting(instance)).quote).toBeNull();

    const borrowed = other.stamp('c3', new URL(`${remote.origin}/notes/x`), target.id!);
    await deliver(
      instance,
      wrap(
        Create,
        remote.note('c3', 'permiso de otra', {
          quote: target.id!,
          quoteAuthorization: borrowed,
        }),
      ),
    );
    expect((await quoting(instance)).quote).toBeNull();
  });

  it('enseña las del formato antiguo y oculta las de quien está bloqueado', async () => {
    const { instance, target } = await setupQuote('c4');
    const note = remote.note('c4', 'mira', { quoteUrl: target.id! });
    await deliver(instance, wrap(Create, note));
    expect((await quoting(instance)).quote).toMatchObject({ state: 'accepted' });

    const author = await instance.find(other);
    await instance.request('POST', '/api/blocks', { accountId: author });
    expect((await quoting(instance)).quote).toEqual({ state: 'hidden' });
  });
});

describe('que me citen', () => {
  const requestFor = (instance: Instance, postId: string, quoting: string) =>
    new QuoteRequest({
      id: new URL(`${remote.origin}/quote-requests/${quoting}-${++sequence}`),
      actor: remote.actorUri,
      object: noteUri(instance, postId),
      instrument: new URL(`${remote.origin}/notes/${quoting}`),
    });
  /** La respuesta de bob: si se aceptó, la dirección del permiso. */
  async function ask(instance: Instance, postId: string, quoting: string) {
    remote.received.length = 0;
    await remote.send(instance.me, requestFor(instance, postId, quoting));
    let stamp: string | null | undefined;
    await until(async () => {
      const [yes] = receivedOf(remote, Accept) as Accept[];
      if (yes) stamp = yes.resultId?.href;
      else if (receivedOf(remote, Reject).length) stamp = null;
      return stamp !== undefined;
    });
    return stamp;
  }
  const activityJson = async (instance: Instance, url: string) => {
    const response = await instance.app.inject({
      url: new URL(url).pathname,
      headers: { accept: 'application/activity+json' },
    });
    return { status: response.statusCode, body: response.body };
  };

  it('da el permiso, avisa de la cita, la enseña y lo retira', async () => {
    const instance = await setup();
    await instance.followBob();
    const mine = await instance.publish('lo mío');
    const note = await activityJson(instance, noteUri(instance, mine).href);
    expect(note.body).toContain('canQuote');

    const quoting = new URL(`${remote.origin}/notes/q1`);
    const stamp = (await ask(instance, mine, 'q1'))!;
    expect(stamp).toContain('/quotes/');
    // Pedirlo otra vez da el mismo.
    expect(await ask(instance, mine, 'q1')).toBe(stamp);
    const published = await activityJson(instance, stamp);
    expect(published.body).toContain(quoting.href);

    await deliver(
      instance,
      wrap(
        Create,
        remote.note('q1', 'te cito', {
          quote: noteUri(instance, mine),
          quoteAuthorization: new URL(stamp),
        }),
      ),
    );
    const notices = await instance.notices();
    expect(notices.map((notice) => notice.kind)).toContain('quote');
    const quoted = async () =>
      (
        await instance.request<{
          items: { postId?: string; quote?: { post?: { own?: boolean } } | null }[];
        }>('GET', '/api/timeline')
      ).body.items.find((item) => item.postId && item.quote !== undefined)!;
    const entry = await quoted();
    expect(entry.quote).toMatchObject({ state: 'accepted', post: { own: true } });

    remote.received.length = 0;
    const revoked = await instance.request(
      'DELETE',
      `/api/remote-posts/${entry.postId!}/quote`,
    );
    expect(revoked.status).toBe(204);
    expect((await quoted()).quote).toBeNull();
    expect((await activityJson(instance, stamp)).status).toBe(404);
    await until(() => Promise.resolve(receivedOf(remote, Delete).length > 0));
    // Y no se vuelve a dar.
    expect(await ask(instance, mine, 'q1')).toBeNull();
  }, 20_000);

  it('solo lo da a quien dicen las reglas, y nunca a lo privado', async () => {
    const instance = await setup();
    const mine = await instance.publish('lo mío');
    const policy = (quotePolicy: string) =>
      instance.request('PATCH', '/api/profile', { quotePolicy });

    await policy('nobody');
    expect(await ask(instance, mine, 'p1')).toBeNull();
    await policy('followers');
    expect(await ask(instance, mine, 'p2')).toBeNull();
    await policy('anyone');
    expect(await ask(instance, mine, 'p3')).not.toBeNull();

    const secret = (
      await instance.request<{ id: string }>('POST', '/api/posts', {
        content: 'solo seguidores',
        visibility: 'followers',
      })
    ).body.id;
    expect(await ask(instance, secret, 'p4')).toBeNull();
  });
});

describe('citar', () => {
  interface Own {
    id: string;
    quote: { state: string; url: string; post: { contentHtml: string } | null } | null;
  }
  const read = async (instance: Instance, id: string) =>
    (await instance.request<{ post: Own }>('GET', `/api/posts/${id}`)).body.post;
  const notesOf = async (type: typeof Create | typeof Update) =>
    Promise.all(
      (receivedOf(remote, type) as (Create | Update)[]).map(
        async (activity) => (await activity.getObject()) as Note,
      ),
    );

  /** bob publica algo, lo seguimos y lo citamos. */
  async function quoteBob(id: string) {
    const instance = await setup();
    await instance.followBob();
    const target = remote.note(id, '<p>lo de bob</p>');
    await deliver(instance, wrap(Create, target));
    const [entry] = await instance.timeline();
    remote.received.length = 0;
    const created = await instance.request<Own>('POST', '/api/posts', {
      content: 'mira esto',
      quoteRemoteId: entry!.postId,
    });
    expect(created.status).toBe(201);
    expect(created.body.quote).toMatchObject({
      state: 'pending',
      post: { contentHtml: '<p>lo de bob</p>' },
    });
    await until(() => Promise.resolve(receivedOf(remote, QuoteRequest).length > 0));
    const [asked] = receivedOf(remote, QuoteRequest) as QuoteRequest[];
    return { instance, target, mine: created.body.id, asked: asked! };
  }
  const answer = (
    type: typeof Accept | typeof Reject,
    request: QuoteRequest,
    result?: URL,
  ) =>
    new type({
      id: new URL(`${remote.origin}/activities/${++sequence}`),
      actor: remote.actorUri,
      object: request.id,
      ...(result && { result }),
    });

  it('pide permiso, publica la cita con él y lo pierde si lo retiran', async () => {
    const { instance, target, mine, asked } = await quoteBob('m1');
    expect(asked.objectId?.href).toBe(target.id!.href);
    await until(() => Promise.resolve(receivedOf(remote, Create).length > 0));
    const [sent] = await notesOf(Create);
    expect(sent!.quoteId?.href).toBe(target.id!.href);
    expect(sent!.quoteAuthorizationId).toBeNull();
    expect(String(sent!.content)).toContain('class="quote-inline"');

    remote.received.length = 0;
    const stamp = remote.stamp('m1', noteUri(instance, mine), target.id!);
    await deliver(instance, answer(Accept, asked, stamp));
    expect((await read(instance, mine)).quote).toMatchObject({ state: 'accepted' });
    await until(() => Promise.resolve(receivedOf(remote, Update).length > 0));
    const [updated] = await notesOf(Update);
    expect(updated!.quoteAuthorizationId?.href).toBe(stamp.href);

    remote.received.length = 0;
    await deliver(instance, wrap(Delete, stamp));
    expect((await read(instance, mine)).quote).toMatchObject({
      state: 'rejected',
      post: null,
    });
    await until(() => Promise.resolve(receivedOf(remote, Update).length > 0));
    const [withdrawn] = await notesOf(Update);
    expect(withdrawn!.quoteId).toBeNull();
    expect(String(withdrawn!.content)).toContain(target.id!.href);
  }, 20_000);

  it('deja el enlace si lo niegan, y no admite un permiso de otro servidor', async () => {
    const { instance, target, mine, asked } = await quoteBob('m2');
    const foreign = other.stamp('m2', noteUri(instance, mine), target.id!);
    await deliver(instance, answer(Accept, asked, foreign));
    expect((await read(instance, mine)).quote).toMatchObject({ state: 'pending' });

    await deliver(instance, answer(Reject, asked));
    expect((await read(instance, mine)).quote).toMatchObject({
      state: 'rejected',
      url: target.id!.href,
    });
  }, 20_000);

  it('cita lo propio sin pedir permiso, y nunca en un mensaje directo', async () => {
    const instance = await setup();
    const first = await instance.publish('lo primero');
    const second = await instance.request<Own>('POST', '/api/posts', {
      content: 'me cito',
      quoteId: first,
    });
    expect(second.body.quote).toMatchObject({ state: 'accepted' });
    expect(second.body.quote?.post?.contentHtml).toContain('lo primero');

    const direct = await instance.request('POST', '/api/posts', {
      content: 'en privado',
      quoteId: first,
      visibility: 'direct',
    });
    expect(direct.status).toBe(400);
  });
});

describe('bloqueos', () => {
  const follow = (instance: Instance) => wrap(Follow, instance.me.actorId);

  it('no deja entrar ni salir nada de una cuenta bloqueada', async () => {
    const instance = await setup();
    const bob = await instance.followBob();
    await deliver(instance, follow(instance));
    await deliver(instance, wrap(Create, remote.note('b1', 'antes')));
    expect(await instance.timeline()).toHaveLength(1);

    const { status } = await instance.request('POST', '/api/blocks', { accountId: bob });
    expect(status).toBe(201);
    expect((await instance.request('GET', `/api/accounts/${bob}`)).body).toMatchObject({
      blocked: true,
    });
    expect(await instance.timeline()).toHaveLength(0);
    expect(await instance.notices()).toHaveLength(0);
    remote.received.length = 0;

    const id = await instance.publish(`adiós @bob@${new URL(remote.origin).host}`);
    await remote.send(instance.me, follow(instance)).catch(() => {});
    await remote.send(instance.me, wrap(Like, noteUri(instance, id))).catch(() => {});
    await settle();
    expect(remote.received).toHaveLength(0);
    expect(await instance.notices()).toHaveLength(0);
    expect((await instance.request('PUT', `/api/accounts/${bob}/follow`)).status).toBe(
      400,
    );
    expect((await instance.request('GET', '/api/following')).body).toEqual({ items: [] });
  });

  it('no deja bloquear el dominio propio', async () => {
    const instance = await setup();
    const result = await instance.request('POST', '/api/blocks', { domain: '127.0.0.1' });
    expect(result.status).toBe(400);
  });

  it('rechaza el envío antes de pedir la clave al firmante', async () => {
    const instance = await setup();
    await db.execute(
      sql`insert into block (kind, value, label) values ('domain', '127.0.0.1', 'local')`,
    );
    await expect(remote.send(instance.me, follow(instance))).rejects.toThrow('403');
    expect(remote.state.requests).toBe(0);
    const search = await instance.request(
      'GET',
      `/api/accounts/search?q=${encodeURIComponent(remote.actorUri.href)}`,
    );
    expect(search.status).toBe(400);
    expect(remote.state.requests).toBe(0);
  });
});

describe('silenciar una conversación', () => {
  const muted = async (instance: Instance, id: string) =>
    (await instance.request<{ muted: boolean }>('GET', `/api/threads/${id}/mute`)).body;

  it('deja de avisar de lo que cuelga de ella, y vuelve a hacerlo al quitarlo', async () => {
    const instance = await setup();
    await instance.find(remote);
    const id = await instance.publish('mi publicación');
    expect(await muted(instance, id)).toEqual({ muted: false });
    expect((await instance.request('PUT', `/api/threads/${id}/mute`)).status).toBe(204);
    expect(await muted(instance, id)).toEqual({ muted: true });

    const mine = noteUri(instance, id);
    await deliver(instance, wrap(Like, mine));
    const answer = (name: string, replyTo: URL) =>
      wrap(
        Create,
        remote.note(name, '<p>hola</p>', {
          mention: instance.me.actorId,
          replyTarget: replyTo,
        }),
      );
    await deliver(instance, answer('r1', mine));
    // También lo que contesta a una respuesta.
    await deliver(instance, answer('r2', new URL(`${remote.origin}/notes/r1`)));
    expect(await instance.notices()).toHaveLength(0);

    // Lo de fuera de la conversación avisa como siempre.
    const other = await instance.publish('otra cosa');
    await deliver(instance, answer('r3', noteUri(instance, other)));
    expect(await instance.notices()).toHaveLength(1);

    await instance.request('DELETE', `/api/threads/${id}/mute`);
    expect(await muted(instance, id)).toEqual({ muted: false });
    await deliver(instance, answer('r4', mine));
    expect(await instance.notices()).toHaveLength(2);
  });

  it('pide sesión y que la publicación exista', async () => {
    const instance = await setup();
    const url = '/api/threads/00000000-0000-7000-8000-000000000000/mute';
    expect((await instance.request('PUT', url)).status).toBe(404);
    const anonymous = await instance.app.inject({ method: 'GET', url });
    expect(anonymous.statusCode).toBe(401);
  });
});

describe('publicaciones fijadas', () => {
  it('las publica en la colección del perfil y avisa al fijar y al quitar', async () => {
    const instance = await setup();
    await instance.find(remote);
    await remote.send(
      instance.me,
      new Follow({
        id: new URL(`${remote.origin}/follows/pins`),
        actor: remote.actorUri,
        object: instance.me.actorId,
      }),
    );
    await until(() => receivedOf(remote, Accept).length === 1);
    const id = await instance.publish('para fijar');
    const featured = async () => {
      const response = await fetch(`${instance.me.actorId.href}/featured`, {
        headers: { accept: 'application/activity+json' },
      });
      return response.text();
    };
    const actor = await fetch(instance.me.actorId, {
      headers: { accept: 'application/activity+json' },
    });
    expect(await actor.text()).toContain(`${instance.me.actorId.href}/featured`);
    expect(await featured()).not.toContain(noteUri(instance, id).href);

    expect((await instance.request('PUT', `/api/posts/${id}/pin`)).status).toBe(204);
    await until(() => receivedOf(remote, Add).length === 1);
    const added = receivedOf(remote, Add)[0] as Add;
    expect(added.objectId?.href).toBe(noteUri(instance, id).href);
    expect(added.targetId?.href).toBe(`${instance.me.actorId.href}/featured`);
    expect(await featured()).toContain(noteUri(instance, id).href);
    const listed = await instance.request<{ items: { id: string }[] }>(
      'GET',
      '/api/pins',
    );
    expect(listed.body.items.map((post) => post.id)).toEqual([id]);

    await instance.request('DELETE', `/api/posts/${id}/pin`);
    await until(() => receivedOf(remote, Remove).length === 1);
    expect(await featured()).not.toContain(noteUri(instance, id).href);
  });

  it('no fija lo privado ni más de cinco', async () => {
    const instance = await setup();
    const hidden = await instance.request<{ id: string }>('POST', '/api/posts', {
      content: 'solo seguidores',
      visibility: 'private',
    });
    const pin = (id: string) => instance.request('PUT', `/api/posts/${id}/pin`);
    expect((await pin(hidden.body.id)).status).toBe(400);
    for (let n = 0; n < 5; n += 1) {
      expect((await pin(await instance.publish(`fija ${n}`))).status).toBe(204);
    }
    const sixth = await instance.publish('sexta');
    expect((await pin(sixth)).body).toMatchObject({ code: 'too_many_pins' });
    // Al borrar una fijada queda sitio.
    const { body } = await instance.request<{ items: { id: string }[] }>(
      'GET',
      '/api/pins',
    );
    await instance.request('DELETE', `/api/posts/${body.items[0]!.id}`);
    expect((await pin(sixth)).status).toBe(204);
  });
});

describe('a quién se contesta', () => {
  it('guarda las menciones de lo recibido, sin uno mismo ni el autor', async () => {
    const instance = await setup();
    await instance.followBob();
    const carla = new URL('https://tercero.example/users/carla');
    const note = new Note({
      id: new URL(`${remote.origin}/notes/grupo`),
      attribution: remote.actorUri,
      content: '<p>hola a los tres</p>',
      to: PUBLIC_COLLECTION,
      tags: [
        new Mention({ href: instance.me.actorId, name: '@ana' }),
        new Mention({ href: remote.actorUri, name: '@bob' }),
        new Mention({ href: carla, name: '@carla' }),
      ],
    });
    await deliver(instance, wrap(Create, note));
    const [entry] = await instance.timeline();
    expect((entry as unknown as { mentions: string[] }).mentions).toEqual([
      'carla@tercero.example',
    ]);
  });
});
