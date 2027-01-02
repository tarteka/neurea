import { request } from '../../shared/api/client';

export type QuotePolicy = 'anyone' | 'followers' | 'nobody';

export interface Profile {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  headerUrl: string | null;
  fields: { name: string; value: string; verifiedAt: string | null }[];
  manuallyApprovesFollowers: boolean;
  quotePolicy: QuotePolicy;
}

export const getProfile = (signal: AbortSignal) =>
  request<Profile>('/profile', { signal });
export const updateProfile = (changes: {
  displayName: string;
  bio: string;
  manuallyApprovesFollowers: boolean;
  quotePolicy: QuotePolicy;
  fields: { name: string; value: string }[];
}) => request<Profile>('/profile', { method: 'PATCH', body: changes });
export const uploadAvatar = (file: File) =>
  request<Profile>('/profile/avatar', { method: 'PUT', body: file });
export const removeAvatar = () => request<void>('/profile/avatar', { method: 'DELETE' });
export const uploadHeader = (file: File) =>
  request<Profile>('/profile/header', { method: 'PUT', body: file });
export const removeHeader = () => request<void>('/profile/header', { method: 'DELETE' });
