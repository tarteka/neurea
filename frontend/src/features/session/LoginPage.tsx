import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage, ApiError } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { ProjectSite } from '../../shared/components/ProjectSite';
import { ErrorMessage } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { DEFAULT_LOGO, useInstance } from '../../shared/instance';
import { useSession } from './session-context';
import { t } from '../../shared/i18n';

/** Lo único que se ve sin sesión. */
export function LoginPage() {
  const { login } = useSession();
  const { name, description, logoUrl } = useInstance();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Aparece cuando el servidor dice que la cuenta tiene verificación en dos pasos.
  const [needsCode, setNeedsCode] = useState(false);
  useDocumentTitle(t('login.title'));

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await login(
        String(data.get('username')),
        String(data.get('password')),
        String(data.get('code') ?? '').trim(),
      );
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'second_factor_required') {
        setNeedsCode(true);
      } else {
        setError(errorMessage(cause));
      }
      setBusy(false);
    }
  }

  return (
    <main className="welcome">
      <section className="hero">
        <img src={logoUrl ?? DEFAULT_LOGO} alt="" width="88" height="88" />
        <h1>{name}</h1>
        {description && <p className="lead">{description}</p>}
        <p>{t('login.intro')}</p>
        <p className="hero-links">
          <Link className="button" to="/acerca">
            <Icon name="info" />
            {t('nav.about')}
          </Link>
          <ProjectSite />
        </p>
      </section>
      <form className="card stack" onSubmit={submit} aria-label={t('login.title')}>
        <h2>{t('login.title')}</h2>
        <label>
          {t('login.user')}
          <input name="username" autoComplete="username" autoCapitalize="none" required />
        </label>
        <label>
          {t('login.password')}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {needsCode && (
          <label>
            {t('login.code')}
            <input name="code" autoComplete="one-time-code" autoFocus required />
          </label>
        )}
        {error && <ErrorMessage message={error} />}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? t('login.entering') : t('login.enter')}
        </button>
      </form>
    </main>
  );
}
