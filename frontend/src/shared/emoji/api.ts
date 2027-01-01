import { request } from '../api/client';
import type { CustomEmoji } from './context';

interface List {
  items: CustomEmoji[];
}

const path = (shortcode: string) => `/emojis/${encodeURIComponent(shortcode)}`;

export const getEmojis = (signal: AbortSignal) => request<List>('/emojis', { signal });
export const uploadEmoji = (shortcode: string, file: File) =>
  request<List>(path(shortcode), { method: 'PUT', body: file });
export const removeEmoji = (shortcode: string) =>
  request<List>(path(shortcode), { method: 'DELETE' });
