import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { formatDate } from '../../shared/format';
import { t } from '../../shared/i18n';
import { type AuthorizedApp, listApps, permissions, revokeApp } from './api';

/** Aplicaciones con acceso a la cuenta. */
export function AppsList() {
  const [apps, setApps] = useState<AuthorizedApp[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listApps(controller.signal).then(
      (result) => setApps(result.items),
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <section className="card stack" aria-labelledby="apps-title">
      <h2 id="apps-title">{t('apps.title')}</h2>
      <p className="muted">{t('apps.intro')}</p>
      {error && <ErrorMessage message={error} />}
      {!apps && !error && <Loading />}
      {apps?.length === 0 && <p>{t('apps.none')}</p>}
      {apps && apps.length > 0 && (
        <ul className="rows">
          {apps.map((app) => (
            <li key={app.id}>
              <span className="row-name">
                <strong>{app.name}</strong>
                <span className="muted">
                  {permissions(app.scopes)
                    .map((permission) => t(`apps.permission.${permission}`))
                    .join(' · ')}
                </span>
                <span className="muted">
                  {t('apps.since')} {formatDate(app.createdAt)}
                  {app.lastUsedAt &&
                    ` · ${t('apps.lastUsed')} ${formatDate(app.lastUsedAt)}`}
                </span>
              </span>
              <ConfirmButton
                label={t('apps.revoke')}
                question={t('apps.revokeQuestion')}
                onConfirm={async () => {
                  await revokeApp(app.id);
                  setApps((all) => all?.filter((other) => other.id !== app.id) ?? null);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
