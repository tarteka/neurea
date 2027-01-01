import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { t } from '../../shared/i18n';
import { searchAccount } from './api';

/**
 * Adonde mandan otros servidores al pulsar «Seguir» y dar la dirección de esta
 * instancia. Solo abre el perfil: seguir se decide aquí.
 */
export function InteractionPage() {
  useDocumentTitle(t('interaction.title'));
  const [params] = useSearchParams();
  const uri = (params.get('uri') ?? '').replace(/^acct:/, '');
  const [found, setFound] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    searchAccount(uri).then(
      (account) => {
        if (!gone) setFound(account.id);
      },
      (cause: unknown) => {
        if (!gone) setError(errorMessage(cause));
      },
    );
    return () => {
      gone = true;
    };
  }, [uri]);

  if (found) return <Navigate to={`/cuentas/${found}`} replace />;
  return (
    <>
      <h1>{t('interaction.title')}</h1>
      {!error && <Loading />}
      {error && (
        <>
          <ErrorMessage message={error} />
          <p className="muted">{t('interaction.onlyAccounts')}</p>
          <p>
            <Link className="button" to="/buscar">
              {t('connections.findAccounts')}
            </Link>
          </p>
        </>
      )}
    </>
  );
}
