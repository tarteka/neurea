import type { CustomEmoji } from '../../shared/emoji/context';
import { request } from '../../shared/api/client';

export interface Account {
  bot?: boolean;
  emojis?: CustomEmoji[];
  id: string;
  handle: string;
  displayName: string;
  /** Saneado por el servidor. */
  bioHtml: string;
  avatarUrl: string | null;
  headerUrl: string | null;
  /** Valores saneados por el servidor. */
  fields: { name: string; valueHtml: string }[];
  url: string;
  following: 'none' | 'pending' | 'accepted';
  followsYou: boolean;
  /** Ha pedido seguirte y espera respuesta. */
  followRequest: boolean;
  blocked: boolean;
}

export const searchAccount = (query: string) =>
  request<Account>(`/accounts/search?q=${encodeURIComponent(query)}`);
export const getAccount = (id: string, signal?: AbortSignal) =>
  request<Account>(`/accounts/${encodeURIComponent(id)}`, signal ? { signal } : {});
export const setFollowing = (id: string, follow: boolean) =>
  request<Account>(`/accounts/${encodeURIComponent(id)}/follow`, {
    method: follow ? 'PUT' : 'DELETE',
  });
export const setFollower = (id: string, accept: boolean) =>
  request<Account>(`/accounts/${encodeURIComponent(id)}/follower`, {
    method: accept ? 'PUT' : 'DELETE',
  });
export const listConnections = (
  kind: 'following' | 'followers' | 'follow-requests',
  signal: AbortSignal,
) => request<{ items: Account[] }>(`/${kind}`, { signal });
