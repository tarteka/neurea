import { forgetTimelines } from '../posts/timeline-memory';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { onUnauthorized } from '../../shared/api/client';
import * as api from './api';
import { syncPush } from '../notifications/push';
import { ApiError } from '../../shared/api/client';
import { type Session, SessionContext } from './session-context';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Session['status']>('loading');

  useEffect(() => {
    onUnauthorized(() => setStatus('anonymous'));
    const controller = new AbortController();
    api.getSession(controller.signal).then(
      () => setStatus('authenticated'),
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        // Sin red no se sabe si hay sesión: no se pide la contraseña.
        const offline = cause instanceof ApiError && cause.status === 0;
        setStatus(offline ? 'offline' : 'anonymous');
      },
    );
    return () => controller.abort();
  }, []);

  useEffect(() => {
    // Sin avisos activados no hace nada; si falla, se reintenta la próxima vez.
    if (status === 'authenticated') syncPush().catch(() => {});
  }, [status]);

  const session = useMemo<Session>(
    () => ({
      status,
      async login(username, password, code) {
        await api.login(username, password, code);
        setStatus('authenticated');
      },
      async logout() {
        await api.logout();
        forgetTimelines();
        setStatus('anonymous');
      },
    }),
    [status],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}
