import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { formatAge, formatDate } from '../../shared/format';
import { Avatar } from '../../shared/components/Avatar';
import { Icon, type IconName } from '../../shared/components/Icon';
import { ErrorMessage } from '../../shared/components/Status';
import { Emojified } from '../../shared/emoji/Emojified';
import { useSession } from '../session/session-context';
import { deletePost, type Post } from './api';
import { Attachments } from './Attachments';
import { LinkPreview } from './LinkPreview';
import { PostEditor } from './PostEditor';
import { useOpenPost } from './useOpenPost';
import { PostText } from './PostText';
import { Warned } from './Warned';
import { VISIBILITY_LABELS } from './visibility';

/** Cuántos lo han hecho; en lo propio no hay botón que pulsar. */
function Count(props: { icon: IconName; value: number; one: string; many: string }) {
  const label = `${props.value} ${props.value === 1 ? props.one : props.many}`;
  return (
    <span className="count" title={label}>
      <Icon name={props.icon} />
      <span aria-hidden="true">{props.value}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

interface PostCardProps {
  post: Post;
  onDeleted(id: string): void;
  /** La publicación principal de su propia página. */
  focused?: boolean;
  /** Dentro de una conversación el enlace al padre sobra. */
  inThread?: boolean;
}

export function PostCard(props: PostCardProps) {
  const { onDeleted, focused = false, inThread } = props;
  const { status } = useSession();
  // La versión editada sustituye a la recibida.
  const [saved, setSaved] = useState<Post | null>(null);
  const [editing, setEditing] = useState(false);
  const post = saved?.id === props.post.id ? saved : props.post;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = post.author.displayName || post.author.username;
  const url = `/publicaciones/${post.id}`;
  const open = useOpenPost(post.id);
  const profileUrl = `/@${post.author.username}`;

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await deletePost(post.id);
      onDeleted(post.id);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <article className={focused ? 'card post focused' : 'card post'} onClick={open}>
      <header>
        {/* Repite el enlace del nombre: fuera del tabulador y del lector de pantalla. */}
        <Link to={profileUrl} tabIndex={-1} aria-hidden="true">
          <Avatar url={post.author.avatarUrl} name={name} />
        </Link>
        <div>
          <Link to={profileUrl} className="name">
            <strong>
              <Emojified text={name} />
            </strong>
          </Link>
          <span className="muted">
            {' · '}
            <Link to={url} className="muted" title={formatDate(post.createdAt)}>
              <time dateTime={post.createdAt}>{formatAge(post.createdAt)}</time>
            </Link>
            {post.editedAt && ' · editada'}
            {post.visibility !== 'public' && ` · ${VISIBILITY_LABELS[post.visibility]}`}
          </span>
          <Link to={profileUrl} className="muted author" tabIndex={-1}>
            @{post.author.username}
          </Link>
        </div>
      </header>
      {post.inReplyToId && !focused && !inThread && (
        <p className="muted">
          <Link to={`/publicaciones/${post.inReplyToId}`}>En respuesta a…</Link>
        </p>
      )}
      {post.replyingTo && (
        <p className="muted">
          <a href={post.replyingTo.url} target="_blank" rel="noopener noreferrer">
            En respuesta a @{post.replyingTo.handle}
          </a>
        </p>
      )}
      {editing && (
        <PostEditor
          post={post}
          onSaved={(updated) => {
            setSaved(updated);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      )}
      <Warned warning={post.contentWarning}>
        {!editing && <PostText html={post.contentHtml} />}
        {!editing && <LinkPreview card={post.card} />}
        <Attachments items={post.attachments} sensitive={post.sensitive} />
      </Warned>
      {status === 'authenticated' && (
        <div className="actions">
          {!focused && (
            <Link to={url} className="action" aria-label="Responder" title="Responder">
              <Icon name="reply" />
            </Link>
          )}
          <Count
            icon="repeat"
            value={post.boosts}
            one="republicación"
            many="republicaciones"
          />
          <Count icon="heart" value={post.favourites} one="favorito" many="favoritos" />
          {!editing && (
            <button
              type="button"
              className="action"
              aria-label="Editar"
              title="Editar"
              onClick={() => setEditing(true)}
            >
              <Icon name="edit" />
            </button>
          )}
          {confirming ? (
            <>
              <span>¿Eliminar definitivamente?</span>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                Sí, eliminar
              </button>
              <button type="button" onClick={() => setConfirming(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button
              type="button"
              className="action"
              aria-label="Eliminar"
              title="Eliminar"
              onClick={() => setConfirming(true)}
            >
              <Icon name="trash" />
            </button>
          )}
        </div>
      )}
      {error && <ErrorMessage message={error} />}
    </article>
  );
}
