import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { onUnauthorized } from '../../shared/api/client';
import * as api from './api';
import { type Session, SessionContext } from './session-context';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Session['status']>('loading');

  useEffect(() => {
    onUnauthorized(() => setStatus('anonymous'));
    const controller = new AbortController();
    api.getSession(controller.signal).then(
      () => setStatus('authenticated'),
      () => {
        if (!controller.signal.aborted) setStatus('anonymous');
      },
    );
    return () => controller.abort();
  }, []);

  const session = useMemo<Session>(
    () => ({
      status,
      async login(username, password, code) {
        await api.login(username, password, code);
        setStatus('authenticated');
      },
      async logout() {
        await api.logout();
        setStatus('anonymous');
      },
    }),
    [status],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}
