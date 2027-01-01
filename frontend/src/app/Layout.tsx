import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { errorMessage } from '../shared/api/client';
import { ErrorMessage } from '../shared/components/Status';
import { useSession } from '../features/session/session-context';
import { LoginPage } from '../features/session/LoginPage';
import { ProfileProvider } from '../features/profile/ProfileProvider';
import { ComposeDialog } from './ComposeDialog';
import { Sidebar } from './Sidebar';
import { Loading } from '../shared/components/Status';

export function Layout() {
  const { status, logout } = useSession();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(false);

  // Al cambiar de página, el foco pasa al contenido nuevo.
  useEffect(() => {
    if (previous.current !== pathname) main.current?.focus();
    previous.current = pathname;
  }, [pathname]);

  // Sin sesión no se muestra nada más, sea cual sea la dirección.
  if (status === 'loading') return <Loading />;
  if (status === 'anonymous') return <LoginPage />;

  return (
    <ProfileProvider>
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <div className="shell">
        <Sidebar
          onCompose={() => setComposing(true)}
          onLogout={() => {
            setError('');
            logout().catch((cause: unknown) => setError(errorMessage(cause)));
          }}
        />
        <main id="contenido" ref={main} tabIndex={-1}>
          {error && <ErrorMessage message={error} />}
          <Outlet />
        </main>
      </div>
      <ComposeDialog open={composing} onClose={() => setComposing(false)} />
    </ProfileProvider>
  );
}
