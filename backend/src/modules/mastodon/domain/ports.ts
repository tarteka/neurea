export interface OAuthApp {
  id: string;
  name: string;
  website: string | null;
  clientId: string;
  clientSecretHash: string;
  redirectUris: string[];
  scopes: string[];
}

export interface OAuthCode {
  codeHash: string;
  appId: string;
  accountId: string;
  scopes: string[];
  redirectUri: string;
  codeChallenge: string | null;
  expiresAt: Date;
}

export interface OAuthGrant {
  appId: string;
  /** Null en los permisos de la propia aplicación, sin usuario. */
  accountId: string | null;
  scopes: string[];
}

export interface AuthorizedApp {
  id: string;
  name: string;
  website: string | null;
  scopes: string[];
  createdAt: Date;
  lastUsedAt: Date | null;
}

export interface OAuthRepository {
  createApp(app: Omit<OAuthApp, 'id'>): Promise<OAuthApp>;
  findApp(clientId: string): Promise<OAuthApp | null>;
  findAppById(id: string): Promise<OAuthApp | null>;
  countApps(): Promise<number>;
  /** Registradas antes de la fecha y que nadie ha llegado a autorizar. */
  removeUnusedApps(before: Date): Promise<void>;
  /** La más antigua de las que nadie ha autorizado, para hacer sitio. */
  removeOldestUnusedApp(): Promise<void>;
  saveCode(code: OAuthCode): Promise<void>;
  /** Lo devuelve y lo borra: un código solo sirve una vez. */
  takeCode(codeHash: string): Promise<OAuthCode | null>;
  /** Sin usuario, cada aplicación conserva solo el último. */
  saveToken(tokenHash: string, grant: OAuthGrant): Promise<Date>;
  findToken(tokenHash: string, now: Date): Promise<OAuthGrant | null>;
  removeToken(tokenHash: string, appId: string): Promise<void>;
  /** Las que tienen acceso a la cuenta. */
  authorized(accountId: string): Promise<AuthorizedApp[]>;
  revoke(accountId: string, appId: string): Promise<void>;
}

export const MARKED_TIMELINES = ['home', 'notifications'] as const;
export type MarkedTimeline = (typeof MARKED_TIMELINES)[number];

export interface Marker {
  timeline: MarkedTimeline;
  lastReadId: string;
  version: number;
  updatedAt: Date;
}

export interface MarkerRepository {
  list(): Promise<Marker[]>;
  save(timeline: MarkedTimeline, lastReadId: string): Promise<void>;
}
