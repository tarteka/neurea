import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { useSession } from '../session/session-context';
import { getThread, isRemote, type Thread } from './api';
import { RemotePostCard } from './RemotePostCard';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';
import { t } from '../../shared/i18n';

export function PostPage() {
  const { id = '' } = useParams();
  // La clave reinicia el estado al pasar de una publicación a otra.
  return <Conversation key={id} id={id} />;
}

function Conversation({ id }: { id: string }) {
  useDocumentTitle(t('thread.short'));
  const { status } = useSession();
  const navigate = useNavigate();
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getThread(id, controller.signal).then(setThread, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, [id]);

  const removeReply = (replyId: string) =>
    setThread(
      (current) =>
        current && {
          ...current,
          replies: current.replies.filter((reply) => reply.id !== replyId),
        },
    );

  return (
    <>
      <h1>{t('thread.short')}</h1>
      <p>
        <Link to="/">{t('app.backHome')}</Link> ·{' '}
        <Link to={`/conversacion/${id}`}>{t('thread.seeFull')}</Link>
      </p>
      {error && <ErrorMessage message={error} />}
      {!thread && !error && <Loading />}
      {thread && (
        <>
          {thread.parent &&
            ('deleted' in thread.parent ? (
              <p className="card muted">{t('post.deleted')}</p>
            ) : isRemote(thread.parent) ? (
              <RemotePostCard post={thread.parent} />
            ) : (
              <PostCard
                post={thread.parent}
                onDeleted={() => setThread({ ...thread, parent: { deleted: true } })}
              />
            ))}
          <PostCard post={thread.post} onDeleted={() => void navigate('/')} focused />
          {status === 'authenticated' && (
            <PostComposer
              inReplyToId={id}
              defaultVisibility={thread.post.visibility}
              onPublished={(reply) =>
                setThread({ ...thread, replies: [...thread.replies, reply] })
              }
            />
          )}
          {thread.replies.length > 0 && <h2>{t('post.replies')}</h2>}
          {thread.replies.map((reply) =>
            isRemote(reply) ? (
              <RemotePostCard key={reply.id} post={reply} />
            ) : (
              <PostCard key={reply.id} post={reply} onDeleted={removeReply} inThread />
            ),
          )}
        </>
      )}
    </>
  );
}
