import { useCallback } from 'react';
import { useParams } from 'react-router';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { isRemote } from '../posts/api';
import { PostCard } from '../posts/PostCard';
import { RemotePostCard } from '../posts/RemotePostCard';
import { getConversation } from './api';
import { useLoad } from './useLoad';

/** Más allá, la sangría dejaría las tarjetas sin sitio. */
const MAX_INDENT = 4;

export function ConversationPage() {
  const { id = '' } = useParams();
  return <Thread key={id} id={id} />;
}

function Thread({ id }: { id: string }) {
  useDocumentTitle('Conversación completa');
  const load = useCallback((signal: AbortSignal) => getConversation(id, signal), [id]);
  const { data, setData, error } = useLoad(load);

  const remove = (gone: string) =>
    setData(
      (current) =>
        current && {
          ...current,
          items: current.items.map((item) =>
            item.id === gone ? { ...item, post: null } : item,
          ),
        },
    );

  return (
    <>
      <h1>Conversación completa</h1>
      {error && <ErrorMessage message={error} />}
      {!data && !error && <Loading />}
      {data?.partial && (
        <p className="muted" role="status">
          Es muy larga o algún servidor tarda: puede que falten respuestas.
        </p>
      )}
      {data?.items.map((item) => (
        <div
          key={item.id}
          className={`stack depth-${Math.min(item.depth, MAX_INDENT)}`}
          aria-current={item.id === id ? 'true' : undefined}
        >
          {!item.post ? (
            <p className="card muted">Publicación no disponible.</p>
          ) : isRemote(item.post) ? (
            <RemotePostCard post={item.post} />
          ) : (
            <PostCard post={item.post} onDeleted={remove} focused={item.id === id} />
          )}
        </div>
      ))}
    </>
  );
}
