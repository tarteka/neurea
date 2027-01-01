import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { Icon, type IconName } from '../../shared/components/Icon';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { AccountCard } from './AccountCard';
import { type Account, listConnections } from './api';
import { t } from '../../shared/i18n';

export function ConnectionsPage() {
  useDocumentTitle(t('nav.connections'));
  // Aceptar, rechazar o expulsar mueve cuentas de una lista a otra.
  const [version, setVersion] = useState(0);
  const moved = () => setVersion((value) => value + 1);
  const [counts, setCounts] = useState<Partial<Record<Kind, number>>>({});
  const count = useCallback(
    (kind: Kind, total: number) => setCounts((all) => ({ ...all, [kind]: total })),
    [],
  );
  return (
    <>
      <h1>{t('nav.connections')}</h1>
      <p className="toolbar">
        <Link className="button" to="/buscar">
          <Icon name="search" />
          {t('connections.findAccounts')}
        </Link>
      </p>
      <Tabs
        label={t('nav.connections')}
        // Todas a la vez, para saber cuántas hay en cada una.
        eager
        tabs={SECTIONS.map(({ kind, id, title, icon, empty }) => ({
          id,
          label: title,
          icon,
          count: counts[kind] ?? 0,
          content: (
            <Connections
              kind={kind}
              title={title}
              icon={icon}
              empty={empty}
              version={version}
              onFollowersChange={moved}
              onCount={count}
            />
          ),
        }))}
      />
    </>
  );
}

type Kind = 'following' | 'followers' | 'follow-requests';

const SECTIONS = [
  {
    kind: 'following',
    id: 'siguiendo',
    title: t('connections.following'),
    icon: 'users',
    empty: t('connections.notFollowing'),
  },
  {
    kind: 'followers',
    id: 'seguidores',
    title: t('connections.followers'),
    icon: 'userPlus',
    empty: t('connections.noFollowers'),
  },
  {
    kind: 'follow-requests',
    id: 'solicitudes',
    title: t('connections.requests'),
    icon: 'clock',
    empty: t('connections.noRequests'),
  },
] as const;

interface ConnectionsProps {
  kind: Kind;
  title: string;
  icon: IconName;
  empty: string;
  /** Al cambiar, la lista se vuelve a pedir. */
  version: number;
  onFollowersChange(): void;
  onCount(kind: Kind, total: number): void;
}

function Connections(props: ConnectionsProps) {
  const { kind, title, icon, empty, version, onFollowersChange, onCount } = props;
  const [items, setItems] = useState<Account[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listConnections(kind, controller.signal).then(
      (result) => setItems(result.items),
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, [kind, version]);

  useEffect(() => {
    if (items) onCount(kind, items.length);
  }, [items, kind, onCount]);

  function change(changed: Account) {
    const before = items?.find((a) => a.id === changed.id);
    setItems(
      (current) => current?.map((a) => (a.id === changed.id ? changed : a)) ?? null,
    );
    if (
      before?.followsYou !== changed.followsYou ||
      before?.followRequest !== changed.followRequest
    ) {
      onFollowersChange();
    }
  }

  return (
    <section className="account-list" aria-label={title}>
      {error && <ErrorMessage message={error} />}
      {!items && !error && <Loading />}
      {items?.length === 0 && <Empty icon={icon}>{empty}</Empty>}
      {items?.map((account) => (
        <AccountCard key={account.id} account={account} onChange={change} />
      ))}
    </section>
  );
}
