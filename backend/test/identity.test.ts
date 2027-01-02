import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { AccountAlreadyExistsError } from '../src/modules/identity/domain/account.ts';
import { totpCode } from '../src/modules/identity/domain/totp.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const ORIGIN = 'https://social.example';
const PASSWORD = 'una-contraseña-de-prueba';

const { client, db } = createDatabase(testDatabaseUrl());
afterAll(() => client.end());

let services: ReturnType<typeof createTestApi>['identity'];
let app: Awaited<ReturnType<typeof createApp>>;
afterEach(() => app.close());

beforeEach(async () => {
  await db.execute(sql`truncate local_account cascade`);
  const api = createTestApi(db);
  services = api.identity;
  app = await createApp({
    production: true,
    appOrigin: ORIGIN,
    checkReadiness: () => Promise.resolve(),
    apiRoutes: api.routes,
  });
  await services.accounts.create('ana', PASSWORD);
});

interface Init {
  body?: string | Uint8Array;
  headers?: Record<string, string>;
}

/** Igual que un navegador en el origen de la instancia. */
async function request(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  init: Init = {},
) {
  return app.inject({
    method,
    url,
    headers: { origin: ORIGIN, ...init.headers },
    ...(init.body !== undefined && { payload: Buffer.from(init.body) }),
  });
}

const json = (body: unknown, headers: Record<string, string> = {}): Init => ({
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...headers },
});

async function login(): Promise<string> {
  const response = await request(
    'POST',
    '/api/session',
    json({ username: 'ana', password: PASSWORD }),
  );
  expect(response.statusCode).toBe(204);
  return String(response.headers['set-cookie']).split(';')[0]!;
}

const sessionStatus = async (cookie: string) =>
  (await request('GET', '/api/session', { headers: { cookie } })).statusCode;

describe('cuenta única', () => {
  it('no admite una segunda cuenta', async () => {
    await expect(services.accounts.create('otra', PASSWORD)).rejects.toThrow(
      AccountAlreadyExistsError,
    );
    await expect(
      db.execute(
        sql`insert into local_account (username, password_hash, singleton) values ('x', 'x', false)`,
      ),
    ).rejects.toMatchObject({
      cause: { constraint_name: 'local_account_singleton' },
    });
  });

  it('no guarda la contraseña ni el token en claro', async () => {
    const token = (await login()).split('=')[1]!;
    const rows = await db.execute(
      sql`select password_hash, token_hash from local_account join session on account_id = id`,
    );
    expect(rows[0]!['password_hash']).toMatch(/^\$argon2id\$/);
    expect(rows[0]!['token_hash']).not.toBe(token);
  });

  it('no ofrece registro', async () => {
    const response = await request('POST', '/api/accounts', json({ username: 'x' }));
    expect(response.statusCode).toBe(404);
  });
});

describe('sesión', () => {
  it('usa una cookie protegida', async () => {
    const response = await request(
      'POST',
      '/api/session',
      json({ username: 'ANA', password: PASSWORD }),
    );
    const cookie = response.headers['set-cookie'];
    expect(cookie).toContain('__Host-session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
  });

  it.each([
    ['ana', 'incorrecta-incorrecta'],
    ['nadie', PASSWORD],
  ])('rechaza las credenciales de %s', async (username, password) => {
    const response = await request('POST', '/api/session', json({ username, password }));
    expect(response.statusCode).toBe(401);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('deja de valer en el servidor al cerrarla', async () => {
    const cookie = await login();
    expect(await sessionStatus(cookie)).toBe(200);
    await request('DELETE', '/api/session', { headers: { cookie } });
    expect(await sessionStatus(cookie)).toBe(401);
  });

  it('caduca', async () => {
    const cookie = await login();
    await db.execute(sql`update session set expires_at = now() - interval '1 second'`);
    expect(await sessionStatus(cookie)).toBe(401);
  });

  it('se cierra al cambiar la contraseña', async () => {
    const cookie = await login();
    await services.accounts.changePassword('otra-contraseña-distinta');
    expect(await sessionStatus(cookie)).toBe(401);
  });

  it('cambia la contraseña desde la web y solo conserva esa sesión', async () => {
    const other = await login();
    const cookie = await login();
    const change = (currentPassword: string, newPassword: string, auth = cookie) =>
      request(
        'PUT',
        '/api/session/password',
        json({ currentPassword, newPassword }, { cookie: auth }),
      );
    const next = 'otra-contraseña-distinta';

    expect((await change(PASSWORD, next, '')).statusCode).toBe(401);
    expect((await change('mal', next)).statusCode).toBe(403);
    expect((await change(PASSWORD, 'corta')).statusCode).toBe(400);
    const response = await change(PASSWORD, next);
    expect(response.statusCode).toBe(204);

    const renewed = String(response.headers['set-cookie']).split(';')[0]!;
    expect(await sessionStatus(renewed)).toBe(200);
    expect(await sessionStatus(cookie)).toBe(401);
    expect(await sessionStatus(other)).toBe(401);
  });

  it('responde 429 tras demasiados fallos, aunque luego acierte', async () => {
    const attempt = (password: string) =>
      request('POST', '/api/session', json({ username: 'ana', password }));
    for (let i = 0; i < 5; i++) expect((await attempt('mal')).statusCode).toBe(401);
    const blocked = await attempt(PASSWORD);
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('perfil', () => {
  it('solo lo lee y lo cambia la sesión', async () => {
    expect((await request('PATCH', '/api/profile', json({ bio: 'x' }))).statusCode).toBe(
      401,
    );
    const cookie = await login();
    await request(
      'PATCH',
      '/api/profile',
      json({ displayName: ' Ana ', bio: 'Hola' }, { cookie }),
    );
    expect((await request('GET', '/api/profile')).statusCode).toBe(401);
    const read = await request('GET', '/api/profile', { headers: { cookie } });
    expect(read.json()).toEqual({
      username: 'ana',
      displayName: 'Ana',
      bio: 'Hola',
      manuallyApprovesFollowers: false,
      quotePolicy: 'anyone',
      fields: [],
      headerUrl: null,
      avatarUrl: null,
    });
  });

  it('valida longitudes y campos desconocidos', async () => {
    const cookie = await login();
    for (const body of [{ bio: 'a'.repeat(501) }, { username: 'otra' }]) {
      const response = await request('PATCH', '/api/profile', json(body, { cookie }));
      expect(response.statusCode).toBe(400);
    }
  });

  it('recodifica el avatar y elimina los metadatos', async () => {
    const cookie = await login();
    const photo = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#336699' },
    })
      .withExif({ IFD0: { Copyright: 'dato privado' } })
      .jpeg()
      .toBuffer();
    const upload = await request('PUT', '/api/profile/avatar', {
      body: photo,
      headers: { cookie, 'content-type': 'image/jpeg' },
    });
    expect(upload.statusCode).toBe(200);

    const served = await request('GET', '/api/avatar');
    expect(served.headers['content-type']).toBe('image/webp');
    const metadata = await sharp(served.rawPayload).metadata();
    expect([metadata.width, metadata.height, metadata.exif]).toEqual([
      400,
      400,
      undefined,
    ]);
  });

  it.each([
    [
      'un SVG',
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      400,
    ],
    ['un PNG corrupto', Buffer.from('89504e470d0a1a0a00000000', 'hex'), 400],
    ['más de 5 MiB', new Uint8Array(5 * 1024 * 1024 + 1), 413],
  ])('rechaza como avatar %s', async (_, body, status) => {
    const cookie = await login();
    const response = await request('PUT', '/api/profile/avatar', {
      body,
      headers: { cookie },
    });
    expect(response.statusCode).toBe(status);
  });
});

describe('verificación en dos pasos', () => {
  const codeAt = (secret: string, offset = 0) =>
    totpCode(secret, Math.floor(Date.now() / 30_000) + offset);
  const signIn = (code?: string) =>
    request(
      'POST',
      '/api/session',
      json({ username: 'ana', password: PASSWORD, ...(code && { code }) }),
    );

  async function enable() {
    const cookie = await login();
    const setup = await request(
      'POST',
      '/api/session/two-factor',
      json({ password: PASSWORD }, { cookie }),
    );
    const { secret } = setup.json<{ secret: string }>();
    // El intervalo anterior, para que quede libre el actual.
    const done = await request(
      'PUT',
      '/api/session/two-factor',
      json({ code: codeAt(secret, -1) }, { cookie }),
    );
    expect(done.statusCode).toBe(200);
    return {
      secret,
      recoveryCodes: done.json<{ recoveryCodes: string[] }>().recoveryCodes,
      cookie: String(done.headers['set-cookie']).split(';')[0]!,
      oldCookie: cookie,
    };
  }

  it('no se activa sin la contraseña ni sin confirmar un código', async () => {
    const cookie = await login();
    const wrong = await request(
      'POST',
      '/api/session/two-factor',
      json({ password: 'otra' }, { cookie }),
    );
    expect(wrong.statusCode).toBe(403);
    await request(
      'POST',
      '/api/session/two-factor',
      json({ password: PASSWORD }, { cookie }),
    );
    // A medio activar, la contraseña sigue bastando.
    expect((await signIn()).statusCode).toBe(204);
  });

  it('pide un código al entrar, que solo sirve una vez', async () => {
    const { secret, cookie, oldCookie } = await enable();
    expect(await sessionStatus(oldCookie)).toBe(401);
    expect(await sessionStatus(cookie)).toBe(200);
    const [row] = await db.execute(sql`select encrypted_secret from two_factor`);
    expect(row?.['encrypted_secret']).not.toContain(secret);

    const missing = await signIn();
    expect(missing.statusCode).toBe(401);
    expect(missing.json()).toMatchObject({ error: 'second_factor_required' });
    expect(missing.headers['set-cookie']).toBeUndefined();

    const code = codeAt(secret);
    expect((await signIn(code)).statusCode).toBe(204);
    expect((await signIn(code)).json()).toMatchObject({ error: 'invalid_code' });
  });

  it('acepta cada código de recuperación una sola vez', async () => {
    const { recoveryCodes } = await enable();
    expect(recoveryCodes).toHaveLength(10);
    const typed = recoveryCodes[0]!.toLowerCase().replace('-', ' ');
    expect((await signIn(typed)).statusCode).toBe(204);
    expect((await signIn(typed)).statusCode).toBe(401);
  });

  it('limita los intentos de código', async () => {
    const { secret } = await enable();
    for (let i = 0; i < 5; i++) expect((await signIn('malo')).statusCode).toBe(401);
    expect((await signIn(codeAt(secret))).statusCode).toBe(429);
  });

  it('se desactiva con contraseña y código', async () => {
    const { secret, cookie } = await enable();
    const disable = (body: unknown) =>
      request('DELETE', '/api/session/two-factor', json(body, { cookie }));
    expect((await disable({ password: PASSWORD, code: 'malo' })).statusCode).toBe(403);
    expect((await disable({ password: PASSWORD, code: codeAt(secret) })).statusCode).toBe(
      204,
    );
    expect((await signIn()).statusCode).toBe(204);
  });
});
