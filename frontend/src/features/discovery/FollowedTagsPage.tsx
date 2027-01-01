import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import {
  type FollowedTags,
  getFollowedTags,
  refreshTags,
  setTagFollowed,
  setTagServers,
} from './api';
import { useLoad } from './useLoad';
import { t } from '../../shared/i18n';

export function FollowedTagsPage() {
  useDocumentTitle(t('tags.title'));
  const { data, setData, error, setError } = useLoad(getFollowedTags);
  return (
    <>
      <h1>{t('tags.title')}</h1>
      {error && <ErrorMessage message={error} />}
      {!data && !error && <Loading />}
      {data && <Forms state={data} onChange={setData} onError={setError} />}
    </>
  );
}

interface FormsProps {
  state: FollowedTags;
  onChange(state: FollowedTags): void;
  onError(message: string): void;
}

function Forms({ state, onChange, onError }: FormsProps) {
  const [tag, setTag] = useState('');
  const [servers, setServers] = useState(state.servers.join(', '));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    onError('');
    try {
      await action();
    } catch (cause) {
      onError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const follow = (event: SubmitEvent) => {
    event.preventDefault();
    void run(async () => {
      onChange(await setTagFollowed(tag, true));
      setTag('');
    });
  };

  const saveServers = (event: SubmitEvent) => {
    event.preventDefault();
    void run(async () => {
      onChange(await setTagServers(servers.split(/[\s,]+/).filter(Boolean)));
      setMessage(t('tags.serversSaved'));
    });
  };

  const search = () =>
    run(async () => {
      const { added, failed } = await refreshTags();
      const found = t('tags.found', { count: added });
      const errors = failed.length
        ? ` ${t('tags.failed', { servers: failed.join(', ') })}`
        : '';
      setMessage(`${found}${errors}`);
    });

  return (
    <>
      <Tabs
        label={t('nav.tags')}
        tabs={[
          {
            id: 'seguidas',
            label: t('tags.followed'),
            icon: 'hash',
            count: state.tags.length,
            content: (
              <>
                <form className="card stack" onSubmit={follow}>
                  <label>
                    {t('tags.follow')}
                    <input
                      value={tag}
                      maxLength={100}
                      placeholder={t('tags.placeholder')}
                      onChange={(event) => setTag(event.target.value)}
                    />
                  </label>
                  <button
                    className="primary"
                    type="submit"
                    disabled={busy || !tag.trim()}
                  >
                    {t('account.follow')}
                  </button>
                </form>
                {state.tags.length === 0 && <Empty icon="hash">{t('tags.none')}</Empty>}
                <ul>
                  {state.tags.map((name) => (
                    <li key={name} className="actions">
                      <Link to={`/etiquetas/${encodeURIComponent(name)}`}>#{name}</Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void run(async () =>
                            onChange(await setTagFollowed(name, false)),
                          )
                        }
                      >
                        {t('account.unfollow')}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ),
          },
          {
            id: 'servidores',
            label: t('tags.where'),
            icon: 'server',
            content: (
              <>
                <form className="card stack" onSubmit={saveServers}>
                  <label>
                    {t('tags.servers')}
                    <input
                      value={servers}
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(event) => setServers(event.target.value)}
                    />
                  </label>
                  <p className="muted">{t('tags.serversHint')}</p>
                  <div className="actions">
                    <button type="submit" disabled={busy}>
                      {t('tags.saveServers')}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !state.tags.length || !state.servers.length}
                      onClick={() => void search()}
                    >
                      {t('tags.searchNow')}
                    </button>
                  </div>
                </form>
              </>
            ),
          },
        ]}
      />
      <p role="status">{message}</p>
    </>
  );
}
