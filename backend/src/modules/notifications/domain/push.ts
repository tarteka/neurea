import type { NotificationKind } from './notification.ts';

export const MAX_SUBSCRIPTIONS = 20;

/**
 * Textos del aviso en el idioma de ese navegador: los pone la web al suscribirse.
 * `{name}` se sustituye por quien lo ha hecho.
 */
export type PushTexts = Record<PushKind, string>;
/** Para el móvil, que te citen es una mención. */
export type PushKind = Exclude<NotificationKind, 'quote'>;

export interface PushSubscription {
  endpoint: string;
  /** Claves del navegador para cifrar: solo él puede leer el aviso. */
  p256dh: string;
  auth: string;
  texts: PushTexts;
}

export interface PushSubscriptionRepository {
  /** Ligada a la sesión: al cerrarla deja de recibir. */
  save(subscription: PushSubscription, sessionKey: string): Promise<void>;
  remove(endpoint: string): Promise<void>;
  /** Las de sesiones que siguen abiertas. */
  active(now: Date): Promise<PushSubscription[]>;
  count(): Promise<number>;
}

export interface PushSender {
  publicKey(): Promise<string>;
  /** `gone`: el navegador ya no existe y hay que olvidarlo. */
  send(
    subscription: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'> & {
      /** El cifrado anterior al estándar, para las aplicaciones que lo usan. */
      legacy?: boolean;
    },
    payload: string,
  ): Promise<'sent' | 'gone' | 'failed'>;
}
