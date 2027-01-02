import { Link } from 'react-router';
import { Avatar } from '../../shared/components/Avatar';
import { RemoteHtml } from '../../shared/components/RemoteHtml';
import { Emojified } from '../../shared/emoji/Emojified';
import { formatAge, formatDate } from '../../shared/format';
import { t } from '../../shared/i18n';
import type { RemotePost } from './api';
import { Attachments } from './Attachments';
import { useOpenPost } from './useOpenPost';
import { Warned } from './Warned';

/** La publicación citada, dentro de la que la cita. */
export function Quote({ quote }: { quote: NonNullable<RemotePost['quote']> }) {
  if (quote.state === 'hidden') {
    return <p className="quote muted">{t('post.quoteHidden')}</p>;
  }
  return <Quoted post={quote.post} />;
}

function Quoted({
  post,
}: {
  post: Extract<RemotePost['quote'], { post: object }>['post'];
}) {
  const open = useOpenPost(post.postId);
  const { author } = post;
  const name = author.displayName || author.handle;
  const profile = post.own ? `/@${author.handle.split('@')[0]}` : `/cuentas/${author.id}`;
  return (
    <article
      className="quote"
      onClick={(event) => {
        // Que no se abra además la publicación que cita.
        event.stopPropagation();
        open(event);
      }}
    >
      <header>
        <Avatar url={author.avatarUrl} name={name} />
        <div>
          <Link to={profile} className="name">
            <strong>
              <Emojified text={name} emojis={author.emojis ?? []} />
            </strong>
          </Link>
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
          </span>
          <span className="muted author">@{author.handle}</span>
        </div>
      </header>
      <Warned
        warning={
          post.contentWarning && (
            <Emojified text={post.contentWarning} emojis={post.emojis ?? []} />
          )
        }
      >
        <RemoteHtml html={post.contentHtml} />
        <Attachments items={post.attachments} sensitive={post.sensitive ?? false} />
        {post.hasAttachments && post.attachments.length === 0 && (
          <p className="muted">{t('post.hasAttachments')}</p>
        )}
      </Warned>
    </article>
  );
}
