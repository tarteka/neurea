import { request } from '../../shared/api/client';
import { t } from '../../shared/i18n';

/** El navegador sustituye a quien lo haga: `{name}` lo rellena el servidor. */
const texts = () => ({
  follow: `{name} ${t('notifications.follow')}`,
  favourite: `{name} ${t('notifications.favourite')}`,
  boost: `{name} ${t('notifications.boost')}`,
  mention: `{name} ${t('notifications.mention')}`,
});

/** Null si no se puede: navegador sin soporte o sin la aplicación instalada. */
async function registration() {
  // En desarrollo no se registra: `ready` no llegaría nunca.
  const supported = 'serviceWorker' in navigator && 'PushManager' in window;
  // Al cargar la página puede no estar registrado todavía.
  if (!supported || !import.meta.env.PROD) return null;
  // Si no llega a registrarse, `ready` no termina nunca: no se espera para siempre.
  const late = new Promise<null>((resolve) => setTimeout(resolve, 5000, null));
  return Promise.race([navigator.serviceWorker.ready, late]);
}

async function current() {
  return (await (await registration())?.pushManager.getSubscription()) ?? null;
}

const send = (subscription: PushSubscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return request<void>('/push/subscription', {
    method: 'PUT',
    body: { endpoint, keys, texts: texts() },
  });
};

export type PushState = 'unsupported' | 'denied' | 'on' | 'off';

export async function pushState(): Promise<PushState> {
  if (!(await registration())) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return (await current()) ? 'on' : 'off';
}

export async function enablePush(): Promise<PushState> {
  const worker = await registration();
  if (!worker) return 'unsupported';
  if ((await Notification.requestPermission()) !== 'granted') return pushState();
  const { publicKey } = await request<{ publicKey: string }>('/push/key');
  const subscription = await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  await send(subscription);
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const subscription = await current();
  if (subscription) {
    await request<void>('/push/subscription', {
      method: 'DELETE',
      body: { endpoint: subscription.endpoint },
    });
    await subscription.unsubscribe();
  }
  return 'off';
}

/** El servidor olvida el dispositivo al cerrar la sesión: al volver se le recuerda. */
export async function syncPush(): Promise<void> {
  const subscription = await current();
  if (subscription) await send(subscription);
}
