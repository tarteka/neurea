import { request } from '../../shared/api/client';

export const getSession = (signal?: AbortSignal) =>
  request<{ username: string }>('/session', signal ? { signal } : {});
export const login = (username: string, password: string, code?: string) =>
  request<void>('/session', {
    method: 'POST',
    body: { username, password, ...(code && { code }) },
  });
export const getTwoFactor = (signal?: AbortSignal) =>
  request<{ enabled: boolean; recoveryCodesLeft: number }>(
    '/session/two-factor',
    signal ? { signal } : {},
  );
export const setupTwoFactor = (password: string) =>
  request<{ secret: string; username: string }>('/session/two-factor', {
    method: 'POST',
    body: { password },
  });
export const enableTwoFactor = (code: string) =>
  request<{ recoveryCodes: string[] }>('/session/two-factor', {
    method: 'PUT',
    body: { code },
  });
export const disableTwoFactor = (password: string, code: string) =>
  request<void>('/session/two-factor', {
    method: 'DELETE',
    body: { password, code },
  });
export const changePassword = (currentPassword: string, newPassword: string) =>
  request<void>('/session/password', {
    method: 'PUT',
    body: { currentPassword, newPassword },
  });
export const logout = () => request<void>('/session', { method: 'DELETE' });
