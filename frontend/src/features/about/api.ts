import { request } from '../../shared/api/client';

export interface ModeratedServer {
  domain: string;
  blocked: boolean;
  silenced: boolean;
  sensitive: boolean;
  rejectMedia: boolean;
  reason: string;
}

export interface About {
  version: string;
  sourceUrl: string | null;
  /** HTML generado por nuestro servidor. */
  aboutHtml: string;
  rules: string[];
  contactEmail: string;
  contact: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    handle: string;
  } | null;
  /** Null si la instancia no los publica. */
  servers: ModeratedServer[] | null;
}

export interface AboutSettings {
  about: string;
  rules: string[];
  contactEmail: string;
  showModeration: boolean;
}

export const getAbout = (signal: AbortSignal) => request<About>('/about', { signal });
export const getAboutSettings = (signal: AbortSignal) =>
  request<AboutSettings>('/about/settings', { signal });
export const saveAboutSettings = (body: AboutSettings) =>
  request<void>('/about/settings', { method: 'PUT', body });
