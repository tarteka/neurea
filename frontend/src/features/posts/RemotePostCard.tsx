import { BotTag } from '../../shared/components/BotTag';
import { Emojified } from '../../shared/emoji/Emojified';
import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Avatar } from '../../shared/components/Avatar';
import { RemoteHtml } from '../../shared/components/RemoteHtml';
import { ErrorMessage } from '../../shared/components/Status';
import { Icon } from '../../shared/components/Icon';
import { formatAge, formatDate } from '../../shared/format';
import { AccountHover } from '../accounts/AccountHover';
import { MentionHover } from '../accounts/MentionHover';
import { useSession } from '../session/session-context';
import {
  refreshPost,
  revokeQuote,
  type RemotePost,
  setReaction,
  type Visibility,
  votePoll,
} from './api';
import { VISIBILITY_LABELS } from './visibility';
import { Attachments } from './Attachments';
import { BookmarkButton } from './BookmarkButton';
import { type MenuPanel, PostMenu } from './PostMenu';
import { ReportForm } from '../moderation/ReportForm';
import { PollView } from './PollView';
import { PostComposer } from './PostComposer';
import { LinkPreview } from './LinkPreview';
import { Quote } from './Quote';
import { QuoteAction } from './QuoteAction';
import { useOpenPost } from './useOpenPost';
import { Warned } from './Warned';
import { t } from '../../shared/i18n';

export function RemotePostCard(props: {
  post: RemotePost;
  /** Para las listas de las que sale al desmarcarla. */
  onUnliked?: ((id: string) => void) | undefined;
  onUnbookmarked?: ((id: string) => void) | undefined;
}) {
  // Lo que se haya vuelto a pedir manda sobre lo que llegó con la lista.
  const [updated, setUpdated] = useState<RemotePost | null>(null);
  const post = updated ?? props.post;
  const [shown, setShown] = useState(false);
  const { status } = useSession();
  // Lo que se haya abierto desde el menú.
  const [panel, setPanel] = useState<MenuPanel | null>(null);
  const [sentId, setSentId] = useState('');
  const [measure, setMeasure] = useState<'silenced' | 'blocked' | null>(null);

  async function refresh() {
    const found = await refreshPost(post.postId);
    // Su sitio en la lista y quién la impulsó no cambian.
    setUpdated({ ...found, id: post.id, boostedBy: post.boostedBy });
  }
  // Solo se puede retirar el permiso cuando lo citado es nuestro.
  const quotesUs = post.quote?.state === 'accepted' && post.quote.post.own === true;
  async function revoke() {
    await revokeQuote(post.postId);
    setUpdated({ ...post, quote: null });
  }
  const { author } = post;
  const name = author.displayName || author.handle;
  const open = useOpenPost(post.postId);
  const content = (
    <>
      {/* Con la cita a la vista, sobra su «RE: enlace». */}
      <div className={post.quote ? 'has-quote' : undefined}>
        <MentionHover>
          <RemoteHtml html={post.contentHtml} />
        </MentionHover>
      </div>
      {post.poll && (
        <PollView
          poll={post.poll}
          emojis={post.emojis ?? []}
          {...(status === 'authenticated' && {
            onVote: (choices: number[]) => votePoll(post.postId, choices),
          })}
        />
      )}
      <LinkPreview card={post.card} />
      <Attachments items={post.attachments} sensitive={post.sensitive ?? false} />
      {post.hasAttachments && post.attachments.length === 0 && (
        <p className="muted">{t('post.hasAttachments')}</p>
      )}
      {post.quote && <Quote quote={post.quote} />}
    </>
  );

  if (post.filtered && !shown) {
    if (post.filtered.action === 'hide') return null;
    return (
      <article className="card post filtered">
        <p className="muted">{t('filters.matched', { phrase: post.filtered.phrase })}</p>
        <button type="button" onClick={() => setShown(true)}>
          {t('filters.show')}
        </button>
      </article>
    );
  }

  if (measure) {
    return (
      <article className="card post filtered">
        <p role="status">
          {measure === 'blocked'
            ? t('post.nowBlocked', { handle: `@${author.handle}` })
            : t('post.nowSilenced', { handle: `@${author.handle}` })}
        </p>
        <Link to={`/cuentas/${author.id}`}>{t('post.seeAccount')}</Link>
      </article>
    );
  }

  return (
    <article className="card post" onClick={open}>
      {post.boostedBy && (
        <p className="muted">
          <Link to={`/cuentas/${post.boostedBy.id}`}>
            <Emojified
              text={post.boostedBy.displayName || post.boostedBy.handle}
              emojis={post.boostedBy.emojis ?? []}
            />
          </Link>{' '}
          <BotTag bot={post.boostedBy.bot} /> {t('post.boosted')}
        </p>
      )}
      <header>
        {/* Repite el enlace del nombre: fuera del tabulador y del lector de pantalla. */}
        <AccountHover id={author.id}>
          <Link to={`/cuentas/${author.id}`} tabIndex={-1} aria-hidden="true">
            <Avatar url={author.avatarUrl} />
          </Link>
        </AccountHover>
        <div>
          <AccountHover id={author.id}>
            <Link to={`/cuentas/${author.id}`} className="name">
              <strong>
                <Emojified text={name} emojis={author.emojis ?? []} />
              </strong>
            </Link>
          </AccountHover>{' '}
          <BotTag bot={author.bot} />
          <span className="muted">
            {' · '}
            <a
              href={post.url}
              target="_blank"
              rel="noopener noreferrer"
              className="muted"
              title={formatDate(post.createdAt)}
            >
              <time dateTime={post.createdAt}>{formatAge(post.createdAt)}</time>
            </a>
            {post.visibility !== 'public' && ` · ${VISIBILITY_LABELS[post.visibility]}`}
          </span>
          <Link to={`/cuentas/${author.id}`} className="muted author" tabIndex={-1}>
            @{author.handle}
          </Link>
        </div>
      </header>
      <Warned
        warning={
          post.contentWarning && (
            <Emojified text={post.contentWarning} emojis={post.emojis ?? []} />
          )
        }
      >
        {content}
      </Warned>
      <div className="post-actions">
        <Reply
          postId={post.postId}
          visibility={post.visibility}
          handles={[author.handle, ...(post.mentions ?? [])]}
        />
        {status === 'authenticated' &&
          (post.visibility === 'public' || post.visibility === 'unlisted') && (
            <QuoteAction
              target={{ quoteRemoteId: post.postId }}
              visibility={post.visibility}
            />
          )}
        {/* Si cambia desde el servidor, los botones se rehacen con lo nuevo. */}
        <Reactions
          key={`${post.liked} ${post.boosted}`}
          post={post}
          onUnliked={() => props.onUnliked?.(post.id)}
        />
        <BookmarkButton
          key={String(post.bookmarked)}
          kind="remote-posts"
          id={post.postId}
          initial={post.bookmarked}
          onRemoved={() => props.onUnbookmarked?.(post.id)}
        />
        <PostMenu
          url={post.url}
          original
          expandTo={`/conversacion/${post.postId}`}
          threadId={status === 'authenticated' ? post.postId : undefined}
          author={
            status === 'authenticated'
              ? {
                  id: author.id,
                  handle: author.handle,
                  onPanel: (next) => {
                    setSentId('');
                    setPanel(next);
                  },
                  onHidden: setMeasure,
                }
              : undefined
          }
          onRefresh={status === 'authenticated' ? refresh : undefined}
          onRevokeQuote={status === 'authenticated' && quotesUs ? revoke : undefined}
        />
      </div>
      {panel && (
        <div className="stack" onClick={(event) => event.stopPropagation()}>
          {panel === 'report' ? (
            <ReportForm accountId={author.id} domain={author.handle.split('@')[1]!} />
          ) : sentId ? (
            <p role="status">
              {t('post.sent')}{' '}
              <Link to={`/publicaciones/${sentId}`}>{t('post.seeThread')}</Link>
            </p>
          ) : (
            <PostComposer
              key={panel}
              initialContent={`@${author.handle} `}
              defaultVisibility={panel === 'message' ? 'direct' : 'public'}
              onPublished={(sent) => setSentId(sent.id)}
            />
          )}
          <button type="button" onClick={() => setPanel(null)}>
            {t('common.close')}
          </button>
        </div>
      )}
    </article>
  );
}

const BUTTONS = [
  { kind: 'boost', state: 'boosted', label: t('post.boost'), icon: 'repeat' },
  { kind: 'like', state: 'liked', label: t('post.favourite'), icon: 'heart' },
] as const;

function Reactions({ post, onUnliked }: { post: RemotePost; onUnliked(): void }) {
  const [active, setActive] = useState({ liked: post.liked, boosted: post.boosted });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggle({ kind, state }: (typeof BUTTONS)[number]) {
    const next = !active[state];
    setBusy(true);
    setError('');
    try {
      await setReaction(post.postId, kind, next);
      setActive((current) => ({ ...current, [state]: next }));
      if (kind === 'like' && !next) onUnliked();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="actions">
        {BUTTONS.filter(
          // Republicar algo privado lo haría público.
          ({ kind }) =>
            kind !== 'boost' ||
            post.visibility === 'public' ||
            post.visibility === 'unlisted',
        ).map((button) => (
          <button
            key={button.kind}
            type="button"
            className={active[button.state] ? 'action active' : 'action'}
            aria-label={button.label}
            title={button.label}
            aria-pressed={active[button.state]}
            disabled={busy}
            onClick={() => void toggle(button)}
          >
            <Icon name={button.icon} />
          </button>
        ))}
      </div>
      {error && <ErrorMessage message={error} />}
    </>
  );
}

function Reply(props: { postId: string; visibility: Visibility; handles: string[] }) {
  const { postId, visibility, handles } = props;
  const { status } = useSession();
  const [open, setOpen] = useState(false);
  const [sentId, setSentId] = useState('');
  if (status !== 'authenticated') return null;
  if (sentId) {
    return (
      <p role="status">
        {t('post.replySent')}{' '}
        <Link to={`/publicaciones/${sentId}`}>{t('post.seeThread')}</Link>
      </p>
    );
  }
  if (!open) {
    return (
      <div className="actions">
        <button
          type="button"
          className="action"
          aria-label={t('post.reply')}
          title={t('post.reply')}
          onClick={() => setOpen(true)}
        >
          <Icon name="reply" />
        </button>
      </div>
    );
  }
  return (
    <PostComposer
      inReplyToRemoteId={postId}
      // Como en Mastodon: las menciones se ven en el texto, y se pueden borrar.
      initialContent={handles.map((handle) => `@${handle} `).join('')}
      defaultVisibility={visibility}
      onPublished={(post) => setSentId(post.id)}
    />
  );
}
