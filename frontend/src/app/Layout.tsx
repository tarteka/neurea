import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { errorMessage } from '../shared/api/client';
import { ErrorMessage } from '../shared/components/Status';
import { useSession } from '../features/session/session-context';
import { LoginPage } from '../features/session/LoginPage';
import { ProfileProvider } from '../features/profile/ProfileProvider';
import { ComposeDialog } from './ComposeDialog';
import { Sidebar } from './Sidebar';
import { toTop } from '../shared/scroll';
import { Loading } from '../shared/components/Status';
import { ToTopButton } from '../shared/components/ToTopButton';
import { t } from '../shared/i18n';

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
  if (status === 'offline') {
    return (
      <main className="public-page">
        <ErrorMessage
          message={t('app.unreachable')}
          onRetry={() => window.location.reload()}
        />
      </main>
    );
  }
  if (status === 'anonymous') {
    // «Acerca de» es la única página que se ve sin sesión, además del acceso.
    if (pathname !== '/acerca') return <LoginPage />;
    return (
      <main className="public-page">
        <Link to="/">{t('app.backToLogin')}</Link>
        <Outlet />
      </main>
    );
  }

  return (
    <ProfileProvider>
      <a className="skip" href="#contenido">
        {t('app.skip')}
      </a>
      <div className="shell">
        <Sidebar
          onCompose={() => setComposing(true)}
          onLogout={() => {
            setError('');
            logout().catch((cause: unknown) => setError(errorMessage(cause)));
          }}
        />
        {/* El título sube al principio; con teclado está «Volver arriba». */}
        <main
          id="contenido"
          ref={main}
          tabIndex={-1}
          onClick={(event) => {
            const target = event.target as Element;
            if (target.closest('h1') && !target.closest('a, button')) toTop();
          }}
        >
          {error && <ErrorMessage message={error} />}
          <Outlet />
        </main>
      </div>
      <ToTopButton />
      <ComposeDialog open={composing} onClose={() => setComposing(false)} />
    </ProfileProvider>
  );
}
