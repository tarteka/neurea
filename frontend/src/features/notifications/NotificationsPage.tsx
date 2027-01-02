import { BotTag } from '../../shared/components/BotTag';
import { Emojified } from '../../shared/emoji/Emojified';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { Icon, type IconName } from '../../shared/components/Icon';
import { formatDate } from '../../shared/format';
import { Avatar } from '../../shared/components/Avatar';
import { AccountCard } from '../accounts/AccountCard';
import { AccountHover } from '../accounts/AccountHover';
import { type Account, getAccount } from '../accounts/api';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { isRemote } from '../posts/api';
import { RemotePostCard } from '../posts/RemotePostCard';
import {
  dismissAllNotices,
  dismissNotice,
  listNotices,
  markRead,
  type Notice,
} from './api';
import { t } from '../../shared/i18n';

const ACTIONS = {
  follow: t('notifications.follow'),
  favourite: t('notifications.favourite'),
  boost: t('notifications.boost'),
  mention: t('notifications.mention'),
  quote: t('notifications.quote'),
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
    label: t('notifications.all'),
    icon: 'bell',
    kinds: ['follow', 'favourite', 'boost', 'mention', 'quote'],
    empty: t('notifications.none'),
  },
  {
    id: 'menciones',
    label: t('notifications.mentions'),
    icon: 'at',
    kinds: ['mention'],
    empty: t('notifications.noMentions'),
  },
  {
    id: 'interacciones',
    label: t('notifications.interactions'),
    icon: 'heart',
    kinds: ['favourite', 'boost', 'quote'],
    empty: t('notifications.noInteractions'),
  },
  {
    id: 'seguidores',
    label: t('connections.followers'),
    icon: 'userPlus',
    kinds: ['follow'],
    empty: t('notifications.noNewFollowers'),
  },
];

export function NotificationsPage() {
  useDocumentTitle(t('notifications.title'));
  return (
    <>
      <h1>{t('notifications.title')}</h1>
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

  async function dismiss(id: string) {
    try {
      await dismissNotice(id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (cause) {
      fail(cause);
    }
  }

  async function dismissAll() {
    await dismissAllNotices();
    setItems([]);
    setCursor(null);
  }

  return (
    <>
      {items.length > 0 && (
        <div className="actions clear-notices">
          <ConfirmButton
            label={t('notifications.clear')}
            question={t('notifications.clearQuestion')}
            onConfirm={dismissAll}
          />
        </div>
      )}
      <Tabs
        label={t('notifications.type')}
        tabs={FILTERS.map(({ id, label, icon, kinds, empty }) => {
          const shown = items.filter((item) => kinds.includes(item.kind));
          return {
            id,
            label,
            icon,
            content: (
              <>
                {shown.map((notice) => (
                  <div key={notice.id} className="dismissable">
                    <NoticeItem notice={notice} />
                    <button
                      type="button"
                      className="dismiss"
                      aria-label={t('notifications.dismiss')}
                      title={t('notifications.dismiss')}
                      onClick={() => void dismiss(notice.id)}
                    >
                      <Icon name="close" />
                    </button>
                  </div>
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
          {t('common.loadMore')}
        </button>
      )}
    </>
  );
}

/** Un seguidor nuevo se ve como en «Conexiones», con su distintivo y sus botones. */
function FollowNotice({ notice }: { notice: Notice }) {
  const [account, setAccount] = useState<Account | null>(null);
  const id = notice.account.id;

  useEffect(() => {
    const controller = new AbortController();
    getAccount(id, controller.signal).then(setAccount, () => {
      // Sin la cuenta completa queda la línea de texto.
    });
    return () => controller.abort();
  }, [id]);

  if (!account) return <NoticeText notice={notice} />;
  return (
    <div className={notice.read ? 'account-list' : 'account-list unread'}>
      <AccountCard
        account={account}
        hover
        onChange={setAccount}
        meta={
          formatDate(notice.createdAt) +
          (notice.read ? '' : ` · ${t('notifications.new')}`)
        }
      />
    </div>
  );
}

function NoticeItem({ notice }: { notice: Notice }) {
  return notice.kind === 'follow' ? (
    <FollowNotice notice={notice} />
  ) : (
    <NoticeText notice={notice} />
  );
}

function NoticeText({ notice }: { notice: Notice }) {
  const { account, post } = notice;
  return (
    <section className={notice.read ? 'notice' : 'notice unread'}>
      <div className="notice-head">
        <AccountHover id={account.id}>
          <Link to={`/cuentas/${account.id}`} tabIndex={-1} aria-hidden="true">
            <Avatar url={account.avatarUrl} />
          </Link>
        </AccountHover>
        <div>
          <AccountHover id={account.id}>
            <Link to={`/cuentas/${account.id}`}>
              <strong>
                <Emojified
                  text={account.displayName || account.handle}
                  emojis={account.emojis ?? []}
                />
              </strong>
            </Link>
          </AccountHover>{' '}
          <BotTag bot={account.bot} /> {ACTIONS[notice.kind]}{' '}
          <span className="muted">· {formatDate(notice.createdAt)}</span>
          {!notice.read && <span className="muted"> · {t('notifications.new')}</span>}
        </div>
      </div>
      {post &&
        (isRemote(post) ? (
          <RemotePostCard post={post} />
        ) : (
          <p className="card">
            <Link to={`/publicaciones/${post.id}`} className="excerpt">
              <Emojified text={post.contentWarning ?? post.content} />
            </Link>
          </p>
        ))}
    </section>
  );
}
