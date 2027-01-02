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
import { BookmarkButton } from './BookmarkButton';
import { LinkPreview } from './LinkPreview';
import { PostEditor } from './PostEditor';
import { PostMenu } from './PostMenu';
import { useOpenPost } from './useOpenPost';
import { PollView } from './PollView';
import { PostText } from './PostText';
import { Quote } from './Quote';
import { QuoteAction } from './QuoteAction';
import { Warned } from './Warned';
import { MentionHover } from '../accounts/MentionHover';
import { VISIBILITY_LABELS } from './visibility';
import { t } from '../../shared/i18n';

/** Cuántos lo han hecho; en lo propio no hay botón que pulsar. */
function Count(props: { icon: IconName; value: number; label: string }) {
  const { label } = props;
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
  /** Se ha fijado o dejado de fijar. */
  onPinChange?: (() => void) | undefined;
  onUnbookmarked?: ((id: string) => void) | undefined;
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
          <Avatar url={post.author.avatarUrl} />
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
            {post.editedAt && ` · ${t('post.edited')}`}
            {post.visibility !== 'public' && ` · ${VISIBILITY_LABELS[post.visibility]}`}
          </span>
          <Link to={profileUrl} className="muted author" tabIndex={-1}>
            @{post.author.username}
          </Link>
        </div>
      </header>
      {post.inReplyToId && !focused && !inThread && (
        <p className="muted">
          <Link to={`/publicaciones/${post.inReplyToId}`}>{t('post.replyingTo')}</Link>
        </p>
      )}
      {post.replyingTo && !inThread && (
        <p className="muted">
          <a href={post.replyingTo.url} target="_blank" rel="noopener noreferrer">
            {t('post.replyingToHandle', { handle: post.replyingTo.handle })}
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
      <Warned warning={post.contentWarning && <Emojified text={post.contentWarning} />}>
        {!editing && (
          <MentionHover>
            <PostText html={post.contentHtml} />
          </MentionHover>
        )}
        {!editing && <LinkPreview card={post.card} />}
        {!editing && post.poll && <PollView poll={post.poll} />}
        <Attachments items={post.attachments} sensitive={post.sensitive} />
        {post.quote && <Quote quote={post.quote} />}
      </Warned>
      {status === 'authenticated' && (
        <div className="post-actions">
          {!focused && (
            <Link
              to={url}
              className="action"
              aria-label={t('post.reply')}
              title={t('post.reply')}
            >
              <Icon name="reply" />
            </Link>
          )}
          {(post.visibility === 'public' || post.visibility === 'unlisted') && (
            <QuoteAction target={{ quoteId: post.id }} visibility={post.visibility} />
          )}
          <Count
            icon="repeat"
            value={post.boosts}
            label={t('post.boostCount', { count: post.boosts })}
          />
          <Count
            icon="heart"
            value={post.favourites}
            label={t('post.favouriteCount', { count: post.favourites })}
          />
          <BookmarkButton
            key={String(post.bookmarked)}
            kind="posts"
            id={post.id}
            initial={post.bookmarked}
            onRemoved={() => props.onUnbookmarked?.(post.id)}
          />
          {!editing && (
            <button
              type="button"
              className="action"
              aria-label={t('post.edit')}
              title={t('post.edit')}
              onClick={() => setEditing(true)}
            >
              <Icon name="edit" />
            </button>
          )}
          {confirming ? (
            <>
              <span>{t('post.deleteQuestion')}</span>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                {t('post.deleteConfirm')}
              </button>
              <button type="button" onClick={() => setConfirming(false)}>
                {t('common.cancel')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="action"
              aria-label={t('post.delete')}
              title={t('post.delete')}
              onClick={() => setConfirming(true)}
            >
              <Icon name="trash" />
            </button>
          )}
          <PostMenu
            url={new URL(url, window.location.origin).href}
            expandTo={url}
            threadId={post.id}
            pinId={
              post.visibility === 'public' || post.visibility === 'unlisted'
                ? post.id
                : undefined
            }
            onPinChange={props.onPinChange}
          />
        </div>
      )}
      {error && <ErrorMessage message={error} />}
    </article>
  );
}
