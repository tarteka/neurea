import { describe, expect, it } from 'vitest';
import type { AppSubscription } from '../domain/push.ts';
import { appPushUseCases } from './app-push.ts';

const device = (name: string, changes: Partial<AppSubscription> = {}) => ({
  tokenHash: name,
  endpoint: `https://push.example/${name}`,
  p256dh: 'clave',
  auth: 'secreto',
  standard: false,
  alerts: ['mention' as const],
  policy: 'all' as const,
  ...changes,
});

describe('avisos push a las aplicaciones', () => {
  it('respeta lo pedido por cada una y olvida las direcciones muertas', async () => {
    const devices = [
      device('todas'),
      device('otra-cosa', { alerts: ['follow'] }),
      device('seguidas', { policy: 'followed' }),
      device('seguidores', { policy: 'follower' }),
      device('nadie', { policy: 'none' }),
      device('muerta'),
    ];
    const sent: string[] = [];
    const removed: string[] = [];
    const push = appPushUseCases({
      subscriptions: {
        save: () => Promise.resolve(),
        find: () => Promise.resolve(null),
        remove: (hash) => {
          removed.push(hash);
          return Promise.resolve();
        },
        all: () => Promise.resolve(devices),
      },
      publicKey: () => Promise.resolve('clave'),
      send: ({ tokenHash }, payload) => {
        sent.push(tokenHash);
        expect(JSON.parse(payload)).toMatchObject({ title: 'Bob te ha mencionado' });
        return Promise.resolve(tokenHash === 'muerta' ? 'gone' : 'sent');
      },
    });
    await push.notify('mention', { name: 'Bob', followed: true, follower: false });
    expect(sent).toEqual(['todas', 'seguidas', 'muerta']);
    expect(removed).toEqual(['muerta']);
  });
});
