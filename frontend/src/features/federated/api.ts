import { request } from '../../shared/api/client';

export interface Relay {
  id: string;
  inboxUrl: string;
  state: 'pending' | 'accepted' | 'rejected';
}

export const getRelays = (signal: AbortSignal) =>
  request<{ items: Relay[] }>('/relays', { signal });
export const addRelay = (inboxUrl: string) =>
  request<Relay>('/relays', { method: 'POST', body: { inboxUrl } });
export const removeRelay = (id: string) =>
  request<void>(`/relays/${encodeURIComponent(id)}`, { method: 'DELETE' });
