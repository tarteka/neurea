import { request } from '../../shared/api/client';
import type { Instance } from '../../shared/instance';

export const getInstance = (signal: AbortSignal) =>
  request<Instance>('/instance', { signal });
export const updateInstance = (body: {
  name: string;
  description: string;
  maxPostLength: number;
}) => request<Instance>('/instance', { method: 'PATCH', body });
export const uploadLogo = (file: File) =>
  request<Instance>('/instance/logo', { method: 'PUT', body: file });
export const removeLogo = () => request<Instance>('/instance/logo', { method: 'DELETE' });
export const getRetention = (signal: AbortSignal) =>
  request<{ days: number }>('/instance/retention', { signal });
export const setRetention = (days: number) =>
  request<void>('/instance/retention', { method: 'PUT', body: { days } });

export const getHideBots = (signal: AbortSignal) =>
  request<{ hide: boolean }>('/instance/bots', { signal });
export const setHideBots = (hide: boolean) =>
  request<void>('/instance/bots', { method: 'PUT', body: { hide } });
