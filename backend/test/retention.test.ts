import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { drizzleRemoteAccountRepository } from '../src/modules/accounts/infrastructure/drizzle-remote-account-repository.ts';
import { drizzleNotificationRepository } from '../src/modules/notifications/infrastructure/drizzle-notification-repository.ts';
import { drizzleBoostRepository } from '../src/modules/posts/infrastructure/drizzle-boost-repository.ts';
import { drizzleReactionRepository } from '../src/modules/posts/infrastructure/drizzle-reaction-repository.ts';
import { drizzleRemotePostRepository } from '../src/modules/posts/infrastructure/drizzle-remote-post-repository.ts';
import { drizzleFollowingRepository } from '../src/modules/relationships/infrastructure/drizzle-following-repository.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { createTestApi } from './test-api.ts';
import { testDatabaseUrl } from './test-database.ts';

const { client, db } = createDatabase(testDatabaseUrl());
afterAll(async () => {
  await client.end();
});
beforeEach(async () => {
  await db.execute(
    sql`truncate local_account, remote_account, instance_settings, relay cascade`,
  );
});

const later = (days: number) => new Date(Date.now() + days * 86_400_000);

describe('limpieza de lo remoto', () => {
  it('borra lo viejo ajeno y conserva lo que afecta a la cuenta', async () => {
    const accounts = drizzleRemoteAccountRepository(db);
    const posts = drizzleRemotePostRepository(db);
    const account = (name: string) =>
      accounts.upsert({
        actorUri: `https://a.example/users/${name}`,
        inboxUri: 'https://a.example/inbox',
        sharedInboxUri: null,
        handle: `${name}@a.example`,
        displayName: name,
        bioHtml: '',
        avatarUrl: null,
        headerUrl: null,
        fields: [],
        emojis: [],
        bot: false,
        url: `https://a.example/@${name}`,
      });
    const stranger = await account('extraña');
    const followed = await account('seguida');
    await drizzleFollowingRepository(db).add(followed.id, 'https://social.example/f/1');
    const add = async (name: string, accountId: string, visibility = 'public') => {
      const uri = `https://a.example/notes/${name}`;
      await posts.insert({
        accountId,
        uri,
        url: uri,
        contentHtml: name,
        contentWarning: null,
        emojis: [],
        mentions: [],
        hasAttachments: false,
        sensitive: false,
        attachments: [],
        replyToPostId: null,
        inReplyToUri: null,
        tags: [],
        poll: null,
        quoteUri: null,
        quoteAuthorizationUri: null,
        quoteApproved: false,
        visibility: visibility as 'public' | 'direct',
        createdAt: new Date('2020-01-01T00:00:00Z'),
      });
      return (await posts.findByUri(uri))!;
    };
    await add('sobra', stranger.id);
    await add('de-seguida', followed.id);
    await add('directo', stranger.id, 'direct');
    const liked = await add('favorita', stranger.id);
    await drizzleReactionRepository(db).add({
      postId: liked.id,
      kind: 'like',
      activityUri: 'https://social.example/likes/1',
    });
    const mention = await add('mención', stranger.id);
    await drizzleNotificationRepository(db).add({
      kind: 'mention',
      accountId: stranger.id,
      postId: null,
      remotePostId: mention.id,
    });
    const boosted = await add('republicada', stranger.id);
    await drizzleBoostRepository(db).add({
      accountId: followed.id,
      postId: boosted.id,
      activityUri: 'https://a.example/boosts/1',
      createdAt: new Date(),
    });

    const api = createTestApi(db);
    const left = async () =>
      (await db.execute(sql`select content_html from remote_post`))
        .map((row) => String(row['content_html']))
        .sort();

    // Publicada hace años pero recibida hoy: aún no.
    expect(await api.pruneRemotePosts()).toBe(0);
    expect(await api.pruneRemotePosts(later(89))).toBe(0);
    expect(await api.pruneRemotePosts(later(91))).toBe(1);
    expect(await left()).toEqual(
      ['de-seguida', 'directo', 'favorita', 'mención', 'republicada'].sort(),
    );
  });

  it('con plazo cero no borra, y el plazo se lee y se cambia con sesión', async () => {
    const api = createTestApi(db);
    await api.identity.accounts.create('ana', 'una-contraseña-de-prueba');
    const { createApp } = await import('../src/app.ts');
    const app = await createApp({
      production: false,
      appOrigin: 'https://social.example',
      checkReadiness: () => Promise.resolve(),
      apiRoutes: api.routes,
    });
    const origin = { origin: 'https://social.example' };
    const anonymous = await app.inject({ url: '/api/instance/retention' });
    expect(anonymous.statusCode).toBe(401);
    const login = await app.inject({
      method: 'POST',
      url: '/api/session',
      headers: origin,
      payload: { username: 'ana', password: 'una-contraseña-de-prueba' },
    });
    const headers = {
      ...origin,
      cookie: String(login.headers['set-cookie']).split(';')[0]!,
    };
    const get = async () =>
      (await app.inject({ url: '/api/instance/retention', headers })).json<object>();
    expect(await get()).toEqual({ days: 90 });
    const put = (days: number) =>
      app.inject({
        method: 'PUT',
        url: '/api/instance/retention',
        headers,
        payload: { days },
      });
    expect((await put(-1)).statusCode).toBe(400);
    expect((await put(0)).statusCode).toBe(204);
    expect(await get()).toEqual({ days: 0 });
    expect(await api.pruneRemotePosts(later(10_000))).toBe(0);
    await app.close();
  });
});
