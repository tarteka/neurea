import { request } from '../../shared/api/client';
import type { Account } from '../accounts/api';
import type { Entry } from '../posts/api';

export interface ConversationItem {
  id: string;
  depth: number;
  /** Null si se eliminó o su autor está bloqueado. */
  post: Entry | null;
}

export interface Conversation {
  items: ConversationItem[];
  partial: boolean;
}

/** `stored`: lo que ya se tiene, al momento; sin ello se pregunta a otros servidores. */
export const getConversation = (id: string, signal: AbortSignal, stored = false) =>
  request<Conversation>(
    `/conversations/${encodeURIComponent(id)}${stored ? '?stored=1' : ''}`,
    { signal },
  );

export interface AccountList {
  id: string;
  title: string;
}

const list = (id: string) => `/lists/${encodeURIComponent(id)}`;
export const getLists = (signal: AbortSignal) =>
  request<{ items: AccountList[] }>('/lists', { signal });
export const getList = (id: string, signal: AbortSignal) =>
  request<AccountList & { members: Account[] }>(list(id), { signal });
export const createList = (title: string) =>
  request<AccountList>('/lists', { method: 'POST', body: { title } });
export const deleteList = (id: string) => request<void>(list(id), { method: 'DELETE' });
export const setMember = (id: string, accountId: string, member: boolean) =>
  request<void>(`${list(id)}/members/${encodeURIComponent(accountId)}`, {
    method: member ? 'PUT' : 'DELETE',
  });

export interface FollowedTags {
  tags: string[];
  servers: string[];
}

export const getFollowedTags = (signal?: AbortSignal) =>
  request<FollowedTags>('/followed-tags', signal ? { signal } : {});
export const setTagFollowed = (tag: string, followed: boolean) =>
  request<FollowedTags>(`/followed-tags/${encodeURIComponent(tag)}`, {
    method: followed ? 'PUT' : 'DELETE',
  });
export const setTagServers = (servers: string[]) =>
  request<FollowedTags>('/tag-servers', { method: 'PUT', body: { servers } });
export const refreshTags = () =>
  request<{ added: number; failed: string[] }>('/followed-tags/refresh', {
    method: 'POST',
  });
