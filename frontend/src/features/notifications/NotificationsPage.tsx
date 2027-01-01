import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import type { IconName } from '../../shared/components/Icon';
import { formatDate } from '../../shared/format';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { isRemote } from '../posts/api';
import { RemotePostCard } from '../posts/RemotePostCard';
import { listNotices, markRead, type Notice } from './api';

const ACTIONS = {
  follow: 'te sigue',
  favourite: 'ha marcado como favorita tu publicación',
  boost: 'ha republicado tu publicación',
  mention: 'te ha mencionado',
};

const FILTERS: {
  id: string;
  label: string;
  icon: IconName;
  kinds: Notice['kind'][];
  empty: string;
}[] = [
  {
    id: 'todos',
    label: 'Todos',
    icon: 'bell',
    kinds: ['follow', 'favourite', 'boost', 'mention'],
    empty: 'No hay avisos.',
  },
  {
    id: 'menciones',
    label: 'Menciones',
    icon: 'at',
    kinds: ['mention'],
    empty: 'No hay menciones.',
  },
  {
    id: 'interacciones',
    label: 'Interacciones',
    icon: 'heart',
    kinds: ['favourite', 'boost'],
    empty: 'No hay favoritos ni republicaciones.',
  },
  {
    id: 'seguidores',
    label: 'Seguidores',
    icon: 'userPlus',
    kinds: ['follow'],
    empty: 'No hay seguidores nuevos.',
  },
];

export function NotificationsPage() {
  useDocumentTitle('Avisos');
  return (
    <>
      <h1>Avisos</h1>
      <Notices />
    </>
  );
}

function Notices() {
  const [items, setItems] = useState<Notice[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const receive = useCallback((page: Awaited<ReturnType<typeof listNotices>>) => {
    setItems((current) => [...current, ...page.items]);
    setCursor(page.nextCursor);
    setLoading(false);
  }, []);

  const fail = useCallback((cause: unknown) => {
    setError(errorMessage(cause));
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listNotices(null, controller.signal).then(
      (page) => {
        receive(page);
        // Ya están a la vista; el resaltado de los nuevos se conserva.
        if (page.items.some((item) => !item.read)) markRead().catch(fail);
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) fail(cause);
      },
    );
    return () => controller.abort();
  }, [receive, fail]);

  function loadMore() {
    setLoading(true);
    void listNotices(cursor).then(receive, fail);
  }

  return (
    <>
      <Tabs
        label="Tipo de aviso"
        tabs={FILTERS.map(({ id, label, icon, kinds, empty }) => {
          const shown = items.filter((item) => kinds.includes(item.kind));
          return {
            id,
            label,
            icon,
            content: (
              <>
                {shown.map((notice) => (
                  <NoticeItem key={notice.id} notice={notice} />
                ))}
                {!loading && !error && shown.length === 0 && (
                  <Empty icon={icon}>{empty}</Empty>
                )}
              </>
            ),
          };
        })}
      />
      {loading && <Loading />}
      {error && <ErrorMessage message={error} />}
      {!loading && cursor && (
        <button type="button" onClick={loadMore}>
          Cargar más
        </button>
      )}
    </>
  );
}

function NoticeItem({ notice }: { notice: Notice }) {
  const { account, post } = notice;
  return (
    <section className={notice.read ? 'stack' : 'stack unread'}>
      <p>
        <Link to={`/cuentas/${account.id}`}>
          <strong>{account.displayName || account.handle}</strong>
        </Link>{' '}
        {ACTIONS[notice.kind]}{' '}
        <span className="muted">· {formatDate(notice.createdAt)}</span>
        {!notice.read && <span className="muted"> · nuevo</span>}
      </p>
      {post &&
        (isRemote(post) ? (
          <RemotePostCard post={post} />
        ) : (
          <p className="card">
            <Link to={`/publicaciones/${post.id}`}>
              {post.contentWarning ?? post.content}
            </Link>
          </p>
        ))}
    </section>
  );
}
