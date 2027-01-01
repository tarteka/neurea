import type { CustomEmoji } from '../../shared/emoji/context';
import { request } from '../../shared/api/client';

export interface Measures {
  blocked: boolean;
  silenced: boolean;
  sensitive: boolean;
  rejectMedia: boolean;
}

export const NO_MEASURES: Measures = {
  blocked: false,
  silenced: false,
  sensitive: false,
  rejectMedia: false,
};

export interface Moderated extends Measures {
  bot?: boolean;
  emojis?: CustomEmoji[];
  kind: 'account' | 'domain';
  label: string;
  accountId: string | null;
  /** Solo en las cuentas de las que se tienen datos. */
  displayName?: string;
  avatarUrl?: string | null;
  /** Solo en los dominios. Se publica en «Acerca de» si está activado. */
  reason: string;
}

export interface Overview {
  items: Moderated[];
  instances: { domain: string; accounts: number }[];
}

const account = (id: string) => `/moderation/accounts/${encodeURIComponent(id)}`;

export const getOverview = (signal: AbortSignal) =>
  request<Overview>('/moderation', { signal });
export const getAccountMeasures = (id: string, signal: AbortSignal) =>
  request<Measures>(account(id), { signal });
export const setAccountMeasures = (id: string, measures: Measures) =>
  request<void>(account(id), { method: 'PUT', body: measures });
export const setDomainReason = (domain: string, reason: string) =>
  request<void>(`/moderation/domains/${encodeURIComponent(domain)}/reason`, {
    method: 'PUT',
    body: { reason },
  });
export const setDomainMeasures = (domain: string, measures: Measures) =>
  request<void>(`/moderation/domains/${encodeURIComponent(domain)}`, {
    method: 'PUT',
    body: measures,
  });

export interface Filter {
  id: string;
  phrase: string;
  action: 'warn' | 'hide';
}

export const getFilters = (signal?: AbortSignal) =>
  request<{ items: Filter[] }>('/filters', signal ? { signal } : {});

export const addFilter = (phrase: string, action: Filter['action']) =>
  request<{ items: Filter[] }>('/filters', { method: 'POST', body: { phrase, action } });

export const removeFilter = (id: string) =>
  request<{ items: Filter[] }>(`/filters/${id}`, { method: 'DELETE' });

export const reportAccount = (id: string, comment: string) =>
  request<void>(`${account(id)}/report`, { method: 'POST', body: { comment } });
