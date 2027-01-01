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

export function FollowedTagsPage() {
  useDocumentTitle('Etiquetas seguidas');
  const { data, setData, error, setError } = useLoad(getFollowedTags);
  return (
    <>
      <h1>Etiquetas seguidas</h1>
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
      setMessage('Servidores guardados.');
    });
  };

  const search = () =>
    run(async () => {
      const { added, failed } = await refreshTags();
      const found = added === 1 ? '1 publicación nueva' : `${added} publicaciones nuevas`;
      const errors = failed.length ? ` No respondieron: ${failed.join(', ')}.` : '';
      setMessage(`Se han traído ${found}.${errors}`);
    });

  return (
    <>
      <Tabs
        label="Etiquetas"
        tabs={[
          {
            id: 'seguidas',
            label: 'Seguidas',
            icon: 'hash',
            count: state.tags.length,
            content: (
              <>
                <form className="card stack" onSubmit={follow}>
                  <label>
                    Seguir una etiqueta
                    <input
                      value={tag}
                      maxLength={100}
                      placeholder="#fediverso"
                      onChange={(event) => setTag(event.target.value)}
                    />
                  </label>
                  <button
                    className="primary"
                    type="submit"
                    disabled={busy || !tag.trim()}
                  >
                    Seguir
                  </button>
                </form>
                {state.tags.length === 0 && (
                  <Empty icon="hash">No sigues ninguna etiqueta.</Empty>
                )}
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
                        Dejar de seguir
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ),
          },
          {
            id: 'servidores',
            label: 'Dónde buscar',
            icon: 'server',
            content: (
              <>
                <form className="card stack" onSubmit={saveServers}>
                  <label>
                    Servidores donde buscar (hasta 3, por ejemplo mastodon.social)
                    <input
                      value={servers}
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(event) => setServers(event.target.value)}
                    />
                  </label>
                  <p className="muted">
                    Tu instancia solo recibe lo de quien sigues. Para encontrar más,
                    pregunta cada 10 minutos a estos servidores, que así sabrán qué
                    etiquetas sigues. Algunos no permiten consultas sin cuenta.
                  </p>
                  <div className="actions">
                    <button type="submit" disabled={busy}>
                      Guardar servidores
                    </button>
                    <button
                      type="button"
                      disabled={busy || !state.tags.length || !state.servers.length}
                      onClick={() => void search()}
                    >
                      Buscar ahora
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
