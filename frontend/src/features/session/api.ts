import { request } from '../../shared/api/client';

export const getSession = (signal?: AbortSignal) =>
  request<{ username: string }>('/session', signal ? { signal } : {});
export const login = (username: string, password: string) =>
  request<void>('/session', { method: 'POST', body: { username, password } });
export const changePassword = (currentPassword: string, newPassword: string) =>
  request<void>('/session/password', {
    method: 'PUT',
    body: { currentPassword, newPassword },
  });
export const logout = () => request<void>('/session', { method: 'DELETE' });
