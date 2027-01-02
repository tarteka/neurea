import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { isRemote } from '../posts/api';
import { PostCard } from '../posts/PostCard';
import { RemotePostCard } from '../posts/RemotePostCard';
import { getConversation } from './api';
import { useLoad } from './useLoad';
import { t } from '../../shared/i18n';

/** Más allá, la sangría dejaría las tarjetas sin sitio. */
const MAX_INDENT = 4;

/** A la lista de la que se venía; si se entró por la dirección, al inicio. */
function BackButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="action back"
      aria-label={t('common.back')}
      title={t('common.back')}
      onClick={() => {
        const { idx } = (window.history.state ?? {}) as { idx?: number };
        void (idx ? navigate(-1) : navigate('/'));
      }}
    >
      <Icon name="back" />
    </button>
  );
}

export function ConversationPage() {
  const { id = '' } = useParams();
  return <Thread key={id} id={id} />;
}

function Thread({ id }: { id: string }) {
  useDocumentTitle(t('thread.title'));
  // Primero lo guardado; lo de otros servidores llega después.
  const load = useCallback(
    (signal: AbortSignal) => getConversation(id, signal, true),
    [id],
  );
  const { data, setData, error } = useLoad(load);
  const [searching, setSearching] = useState(true);
  const loaded = data !== null;
  // Lo borrado mientras se buscaba no debe volver.
  const removed = useRef(new Set<string>());

  useEffect(() => {
    if (!loaded) return;
    const controller = new AbortController();
    getConversation(id, controller.signal).then(
      (full) => {
        setData({
          ...full,
          items: full.items.map((item) =>
            removed.current.has(item.id) ? { ...item, post: null } : item,
          ),
        });
        setSearching(false);
      },
      // Con lo guardado a la vista, un fallo aquí no estorba.
      () => {
        if (!controller.signal.aborted) setSearching(false);
      },
    );
    return () => controller.abort();
  }, [id, loaded, setData]);

  const remove = (gone: string) => {
    removed.current.add(gone);
    setData(
      (current) =>
        current && {
          ...current,
          items: current.items.map((item) =>
            item.id === gone ? { ...item, post: null } : item,
          ),
        },
    );
  };

  return (
    <>
      <h1>
        <BackButton />
        {t('thread.title')}
      </h1>
      {error && <ErrorMessage message={error} />}
      {!data && !error && <Loading />}
      {data && searching && (
        <p className="muted" role="status">
          {t('thread.searching')}
        </p>
      )}
      {data?.partial && (
        <p className="muted" role="status">
          {t('thread.partial')}
        </p>
      )}
      {data?.items.map((item) => (
        <div
          key={item.id}
          className={`stack depth-${Math.min(item.depth, MAX_INDENT)}`}
          aria-current={item.id === id ? 'true' : undefined}
        >
          {!item.post ? (
            <p className="card muted">{t('thread.unavailable')}</p>
          ) : isRemote(item.post) ? (
            <RemotePostCard post={item.post} />
          ) : (
            <PostCard
              post={item.post}
              onDeleted={remove}
              focused={item.id === id}
              // Debajo de otra, lo contestado ya está a la vista.
              inThread={item.depth > 0}
            />
          )}
        </div>
      ))}
    </>
  );
}
