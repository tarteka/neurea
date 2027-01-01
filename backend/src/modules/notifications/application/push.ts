import { InvalidInputError } from '../../../shared/domain/errors.ts';
import type { NotificationKind } from '../domain/notification.ts';
import {
  MAX_SUBSCRIPTIONS,
  type PushSender,
  type PushSubscription,
  type PushSubscriptionRepository,
} from '../domain/push.ts';

const PAGES: Record<NotificationKind, string> = {
  follow: '/avisos',
  favourite: '/avisos',
  boost: '/avisos',
  mention: '/avisos',
};

export function pushUseCases(deps: {
  subscriptions: PushSubscriptionRepository;
  sender: PushSender;
  now?: () => Date;
}) {
  const { subscriptions, sender, now = () => new Date() } = deps;

  return {
    publicKey: () => sender.publicKey(),

    async subscribe(subscription: PushSubscription, sessionKey: string) {
      if ((await subscriptions.count()) >= MAX_SUBSCRIPTIONS) {
        // Renovar una que ya está no ocupa sitio.
        const known = await subscriptions.active(now());
        if (!known.some((item) => item.endpoint === subscription.endpoint)) {
          throw new InvalidInputError(
            'Hay demasiados dispositivos con avisos.',
            'too_many_devices',
            { max: MAX_SUBSCRIPTIONS },
          );
        }
      }
      await subscriptions.save(subscription, sessionKey);
    },

    unsubscribe: (endpoint: string) => subscriptions.remove(endpoint),

    /** Solo dice quién y qué: el texto de la publicación no sale de aquí. */
    async notify(kind: NotificationKind, name: string): Promise<void> {
      const devices = await subscriptions.active(now());
      await Promise.all(
        devices.map(async (device) => {
          const payload = JSON.stringify({
            body: device.texts[kind].replace('{name}', () => name),
            url: PAGES[kind],
            tag: kind,
          });
          if ((await sender.send(device, payload)) === 'gone') {
            await subscriptions.remove(device.endpoint);
          }
        }),
      );
    },
  };
}
