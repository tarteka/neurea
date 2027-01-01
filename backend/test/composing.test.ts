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
let asked: string[];

const truncate = () =>
  db.execute(
    sql`truncate local_account, instance_settings, custom_emoji, link_card, restriction,
      domain_reason cascade`,
  );

beforeEach(async () => {
  await truncate();
  asked = [];
  const api = createTestApi(db, {
    fetchLinkCard: (url) => {
      asked.push(url);
      return Promise.resolve({
        title: 'Título',
        description: 'Texto',
        image: new Uint8Array([1, 2, 3]),
      });
    },
  });
  app = await createApp({
    production: true,
    appOrigin: ORIGIN,
    checkReadiness: () => Promise.resolve(),
    apiRoutes: api.routes,
    federationRoutes: api.federationRoutes,
  });
  await api.identity.accounts.create('ana', PASSWORD);
  const login = await app.inject({
    method: 'POST',
    url: '/api/session',
    headers: { origin: ORIGIN },
    payload: { username: 'ana', password: PASSWORD },
  });
  cookie = String(login.headers['set-cookie']).split(';')[0]!;
});
// Los ajustes y los emoticonos no cuelgan de la cuenta: otras pruebas los verían.
afterEach(async () => {
  await app.close();
  await truncate();
});

const send = (
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: object | Buffer,
) =>
  app.inject({
    method,
    url,
    headers: {
      origin: ORIGIN,
      cookie,
      ...(Buffer.isBuffer(payload) && { 'content-type': 'image/png' }),
    },
    ...(payload && { payload }),
  });

interface Post {
  id: string;
  contentHtml: string;
  format: string;
  card: { url: string; title: string; imageUrl: string | null } | null;
  author: object;
}
const publish = async (body: object) => {
  const response = await send('POST', '/api/posts', body);
  expect(response.statusCode).toBe(201);
  return response.json<Post>();
};

const image = () =>
  sharp({ create: { width: 300, height: 300, channels: 3, background: 'red' } })
    .png()
    .toBuffer();

/** Dos fotogramas distintos, uno rojo y otro azul. */
const moving = () => {
  const frame = (color: number[]) =>
    Array.from({ length: 300 * 300 }, () => color).flat();
  const pixels = Buffer.from([...frame([255, 0, 0]), ...frame([0, 0, 255])]);
  const raw = { width: 300, height: 600, channels: 3, pageHeight: 300 } as const;
  return sharp(pixels, { raw }).gif().toBuffer();
};
const frames = async (url: string) =>
  (await sharp((await send('GET', url)).rawPayload).metadata()).pages ?? 1;

describe('imágenes animadas', () => {
  it('se mueven en emoticonos, avatar y cabecera', async () => {
    const gif = await moving();
    await send('PUT', '/api/emojis/baila', gif);
    expect(await frames('/api/emojis/baila')).toBe(2);
    await send('PUT', '/api/profile/avatar', gif);
    expect(await frames('/api/avatar')).toBe(2);
    await send('PUT', '/api/profile/header', gif);
    expect(await frames('/api/header')).toBe(2);
  });

  it('un emoticono no puede pesar más de 512 KB', async () => {
    const heavy = Buffer.concat([await image(), Buffer.alloc(600 * 1024)]);
    const response = await send('PUT', '/api/emojis/enorme', heavy);
    expect(response.statusCode).toBe(400);
  });
});

describe('escribir publicaciones', () => {
  it('aplica el límite de caracteres elegido', async () => {
    const settings = { name: 'Neurea', description: '', maxPostLength: 100 };
    expect((await send('PATCH', '/api/instance', settings)).statusCode).toBe(200);
    expect((await send('GET', '/api/instance')).json()).toMatchObject({
      maxPostLength: 100,
    });
    const long = { content: 'a'.repeat(101) };
    expect((await send('POST', '/api/posts', long)).statusCode).toBe(400);
    await publish({ content: 'a'.repeat(100) });
    const tiny = { ...settings, maxPostLength: 5 };
    expect((await send('PATCH', '/api/instance', tiny)).statusCode).toBe(400);
  });

  it('guarda Markdown y permite volver a texto plano', async () => {
    const post = await publish({ content: '**hola**', format: 'markdown' });
    expect(post.contentHtml).toBe('<p><strong>hola</strong></p>');
    const edited = await send('PATCH', `/api/posts/${post.id}`, {
      content: '**hola**',
      format: 'plain',
    });
    expect(edited.json<Post>().contentHtml).toBe('<p>**hola**</p>');
  });

  it('añade la vista previa del primer enlace y sirve su imagen', async () => {
    const post = await publish({ content: 'ver https://a.example y https://b.example' });
    expect(asked[0]).toBe('https://a.example');
    expect(post.card).toMatchObject({ url: 'https://a.example', title: 'Título' });
    const picture = await send('GET', post.card!.imageUrl!);
    expect(picture.headers['content-type']).toBe('image/webp');
    const anonymous = await app.inject({ method: 'GET', url: post.card!.imageUrl! });
    expect(anonymous.statusCode).toBe(401);
  });

  it('usa los emoticonos propios y los anuncia al federar', async () => {
    const added = await send('PUT', '/api/emojis/neura', await image());
    expect(added.json()).toMatchObject({ items: [{ shortcode: 'neura' }] });
    expect((await send('PUT', '/api/emojis/no-vale', await image())).statusCode).toBe(
      400,
    );
    await send('PUT', '/api/emojis/gato?category=%20Gatos%20', await image());
    expect((await send('GET', '/api/emojis')).json()).toMatchObject({
      items: [
        { shortcode: 'gato', category: 'Gatos' },
        { shortcode: 'neura', category: '' },
      ],
    });
    await send('DELETE', '/api/emojis/gato');

    const served = await app.inject({ method: 'GET', url: '/api/emojis/neura' });
    expect(served.headers['content-type']).toBe('image/webp');

    await send('PATCH', '/api/profile', { displayName: 'Ana :neura:' });
    const post = await publish({ content: 'hola :neura:' });
    expect(post.contentHtml).toContain('<img class="emoji" src="/api/emojis/neura?v=');

    const profile = await app.inject({
      method: 'GET',
      url: '/.well-known/webfinger?resource=acct:ana@social.example',
      headers: { host: 'social.example' },
    });
    const actor = profile
      .json<{ links: { rel: string; href: string }[] }>()
      .links.find((link) => link.rel === 'self')!.href;
    const activity = async (url: string) =>
      (
        await app.inject({
          method: 'GET',
          url: new URL(url).pathname,
          headers: { host: 'social.example', accept: 'application/activity+json' },
        })
      ).body;
    expect(await activity(actor)).toContain('":neura:"');
    const note = await activity(`${actor}/posts/${post.id}`);
    // En el texto viaja el nombre; la imagen, en la etiqueta `Emoji`.
    expect(note).toContain('<p>hola :neura:</p>');
    expect(note).toContain('"Emoji"');

    await send('DELETE', '/api/emojis/neura');
    expect((await send('GET', '/api/emojis')).json()).toEqual({ items: [] });
  });
});

describe('acerca de', () => {
  const settings = {
    about: 'Mi **rincón**',
    rules: ['Sé amable', '  ', 'Sin spam'],
    contactEmail: 'hola@social.example',
    showModeration: false,
  };
  const about = async () =>
    (await app.inject({ method: 'GET', url: '/api/about' })).json<{
      version: string;
      aboutHtml: string;
      rules: string[];
      servers: { domain: string; reason: string }[] | null;
    }>();

  it('se ve sin sesión y no publica la moderación hasta activarla', async () => {
    const measures = {
      blocked: false,
      silenced: true,
      sensitive: false,
      rejectMedia: false,
    };
    await send('PUT', '/api/moderation/domains/malo.example', measures);
    await send('PUT', '/api/moderation/domains/malo.example/reason', { reason: 'Spam' });
    expect((await send('PUT', '/api/about/settings', settings)).statusCode).toBe(204);
    const hidden = await about();
    expect(hidden).toMatchObject({
      aboutHtml: '<p>Mi <strong>rincón</strong></p>',
      rules: ['Sé amable', 'Sin spam'],
      contact: { handle: '@ana@social.example' },
      servers: null,
    });
    expect(hidden.version).toMatch(/^\d+\.\d+\.\d+$/);

    await send('PUT', '/api/about/settings', { ...settings, showModeration: true });
    expect((await about()).servers).toMatchObject([
      { domain: 'malo.example', silenced: true, reason: 'Spam' },
    ]);
  });

  it('cambiarlo exige sesión', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/api/about/settings',
      headers: { origin: ORIGIN },
      payload: settings,
    });
    expect(response.statusCode).toBe(401);
  });
});

describe('instalable como aplicación', () => {
  const get = (url: string) => app.inject({ method: 'GET', url });
  const manifest = async () =>
    (await get('/api/instance/manifest')).json<{
      name: string;
      icons: { src: string; sizes: string }[];
    }>();

  it('anuncia los iconos de fábrica y, con logotipo, los genera de él', async () => {
    expect((await manifest()).icons[0]?.src).toBe('/icon-192.png');
    expect((await get('/api/instance/icons/icon-192')).statusCode).toBe(404);

    const logo = await sharp({
      create: { width: 40, height: 40, channels: 3, background: '#123456' },
    })
      .png()
      .toBuffer();
    await app.inject({
      method: 'PUT',
      url: '/api/instance/logo',
      headers: { origin: ORIGIN, cookie, 'content-type': 'image/png' },
      payload: logo,
    });

    const { icons } = await manifest();
    expect(icons.map((icon) => icon.sizes)).toEqual(['192x192', '512x512', '512x512']);
    const icon = await get(icons[1]!.src);
    expect(icon.headers['content-type']).toBe('image/png');
    expect((await sharp(icon.rawPayload).metadata()).width).toBe(512);
  });
});
