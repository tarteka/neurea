import {
  type AppSubscription,
  type AppSubscriptionRepository,
  PUSH_TITLES,
  type PushType,
} from '../domain/push.ts';

export function appPushUseCases(deps: {
  subscriptions: AppSubscriptionRepository;
  publicKey(): Promise<string>;
  /** `gone`: la dirección ya no existe. */
  send(
    subscription: AppSubscription,
    payload: string,
  ): Promise<'sent' | 'gone' | 'failed'>;
}) {
  const { subscriptions } = deps;

  return {
    publicKey: () => deps.publicKey(),
    find: (tokenHash: string) => subscriptions.find(tokenHash),
    save: (subscription: AppSubscription) => subscriptions.save(subscription),
    remove: (tokenHash: string) => subscriptions.remove(tokenHash),

    async notify(
      type: PushType,
      from: { name: string; followed: boolean; follower: boolean },
    ): Promise<void> {
      const wanted = (await subscriptions.all()).filter(
        ({ alerts, policy }) =>
          alerts.includes(type) &&
          (policy === 'all' ||
            (policy === 'followed' && from.followed) ||
            (policy === 'follower' && from.follower)),
      );
      const payload = JSON.stringify({
        preferred_locale: 'es',
        notification_type: type,
        title: PUSH_TITLES[type].replace('{name}', () => from.name),
        body: '',
      });
      await Promise.all(
        wanted.map(async (subscription) => {
          if ((await deps.send(subscription, payload)) === 'gone') {
            await subscriptions.remove(subscription.tokenHash);
          }
        }),
      );
    },
  };
}

export type AppPush = ReturnType<typeof appPushUseCases>;
