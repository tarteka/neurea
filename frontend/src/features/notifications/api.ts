import { request } from '../../shared/api/client';
import type { Entry, RemoteAuthor } from '../posts/api';

export interface Notice {
  id: string;
  kind: 'follow' | 'favourite' | 'boost' | 'mention' | 'quote';
  createdAt: string;
  read: boolean;
  account: RemoteAuthor;
  post: (Entry & { kind: 'local' | 'remote' }) | null;
}

export const listNotices = (cursor: string | null, signal?: AbortSignal) =>
  request<{ items: Notice[]; nextCursor: string | null }>(
    cursor ? `/notifications?cursor=${encodeURIComponent(cursor)}` : '/notifications',
    signal ? { signal } : {},
  );
export const unreadCount = (signal: AbortSignal) =>
  request<{ count: number }>('/notifications/unread', { signal });
export const dismissNotice = (id: string) =>
  request<void>(`/notifications/${id}`, { method: 'DELETE' });
export const dismissAllNotices = () =>
  request<void>('/notifications', { method: 'DELETE' });
export const markRead = () => request<void>('/notifications/read', { method: 'POST' });
