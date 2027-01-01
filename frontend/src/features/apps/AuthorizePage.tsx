import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { t } from '../../shared/i18n';
import {
  authorize,
  type AuthorizationRequest,
  checkAuthorization,
  cleanQuery,
  permissions,
} from './api';

/** Una aplicación pide acceso a la cuenta: solo se concede al pulsar el botón. */
export function AuthorizePage() {
  useDocumentTitle(t('apps.authorizeTitle'));
  const query = cleanQuery(useLocation().search);
  const [asked, setAsked] = useState<AuthorizationRequest | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    checkAuthorization(query, controller.signal).then(setAsked, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, [query]);

  async function accept() {
    setBusy(true);
    setError('');
    try {
      const result = await authorize(query);
      if (result.redirect) window.location.assign(result.redirect);
      else setCode(result.code ?? '');
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{t('apps.authorizeTitle')}</h1>
      {error && <ErrorMessage message={error} />}
      {!asked && !error && <Loading />}
      {asked && (
        <section className="card stack">
          <p>
            <strong>{asked.name}</strong> {t('apps.wants')}
          </p>
          <ul>
            {permissions(asked.scopes).map((permission) => (
              <li key={permission}>{t(`apps.permission.${permission}`)}</li>
            ))}
          </ul>
          <p className="muted">
            {t('apps.returnsTo')} <code className="break">{asked.redirectUri}</code>
          </p>
          <p>{t('apps.warning')}</p>
          {code ? (
            <>
              <p>{t('apps.copyCode')}</p>
              <code className="code-block">{code}</code>
            </>
          ) : (
            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => void accept()}
              >
                {t('apps.authorize')}
              </button>
              <Link to="/">{t('common.cancel')}</Link>
            </div>
          )}
        </section>
      )}
    </>
  );
}
