/** Avisos al móvil para las aplicaciones, como los envía Mastodon. */

export const PUSH_TYPES = [
  'mention',
  'reblog',
  'favourite',
  'follow',
  'follow_request',
] as const;
export type PushType = (typeof PUSH_TYPES)[number];

export const PUSH_POLICIES = ['all', 'followed', 'follower', 'none'] as const;
export type PushPolicy = (typeof PUSH_POLICIES)[number];

export interface AppSubscription {
  /** El token al que pertenece: si se le quita el acceso, deja de recibir. */
  tokenHash: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  /** Cifrado actual (RFC 8291); si no, el anterior, que aún usan algunas. */
  standard: boolean;
  alerts: PushType[];
  policy: PushPolicy;
}

export interface AppSubscriptionRepository {
  /** Una por token; y una dirección solo recibe de una. */
  save(subscription: AppSubscription): Promise<void>;
  find(tokenHash: string): Promise<AppSubscription | null>;
  remove(tokenHash: string): Promise<void>;
  all(): Promise<AppSubscription[]>;
}

/** Lo que dice el aviso: quién y qué. El texto de la publicación no sale de aquí. */
export const PUSH_TITLES: Record<PushType, string> = {
  mention: '{name} te ha mencionado',
  reblog: '{name} ha republicado lo tuyo',
  favourite: '{name} ha marcado como favorita tu publicación',
  follow: '{name} te sigue',
  follow_request: '{name} quiere seguirte',
};
