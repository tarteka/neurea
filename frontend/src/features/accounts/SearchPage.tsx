import { type SubmitEvent, useId, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { Tabs } from '../../shared/components/Tabs';
import { Icon } from '../../shared/components/Icon';
import { PostSearch } from '../discovery/PostSearch';
import { AccountCard } from './AccountCard';
import { type Account, searchAccount } from './api';
import { t } from '../../shared/i18n';

export function SearchPage() {
  useDocumentTitle(t('nav.search'));
  return (
    <>
      <h1>{t('nav.search')}</h1>
      <Tabs
        label={t('search.what')}
        tabs={[
          {
            id: 'cuentas',
            label: t('search.accounts'),
            icon: 'users',
            content: <SearchForm />,
          },
          {
            id: 'publicaciones',
            label: t('search.posts'),
            icon: 'edit',
            content: <PostSearch />,
          },
        ]}
      />
    </>
  );
}

function SearchForm() {
  const id = useId();
  const [query, setQuery] = useState('');
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setAccount(null);
    try {
      setAccount(await searchAccount(query.trim()));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="card stack" onSubmit={submit} role="search">
        <label htmlFor={id}>{t('search.address')}</label>
        <input
          id={id}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={300}
        />
        <button className="primary" type="submit" disabled={busy || !query.trim()}>
          <Icon name="search" />
          {t('nav.search')}
        </button>
      </form>
      {busy && <Loading />}
      {error && <ErrorMessage message={error} />}
      {account && <AccountCard account={account} onChange={setAccount} />}
    </>
  );
}
