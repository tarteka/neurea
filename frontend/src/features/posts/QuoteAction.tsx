import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';
import type { Visibility } from './api';
import { PostComposer } from './PostComposer';

/** El botón de citar y, al pulsarlo, dónde escribir. */
export function QuoteAction(props: {
  target: { quoteId: string } | { quoteRemoteId: string };
  visibility: Visibility;
}) {
  const [open, setOpen] = useState(false);
  const [sentId, setSentId] = useState('');
  if (sentId) {
    return (
      <p role="status">
        {t('post.quoteSent')}{' '}
        <Link to={`/publicaciones/${sentId}`}>{t('post.seeThread')}</Link>
      </p>
    );
  }
  return (
    <>
      <div className="actions">
        <button
          type="button"
          className={open ? 'action active' : 'action'}
          aria-label={t('post.quote')}
          title={t('post.quote')}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name="quote" />
        </button>
      </div>
      {open && (
        <PostComposer
          {...props.target}
          defaultVisibility={props.visibility}
          onPublished={(post) => setSentId(post.id)}
        />
      )}
    </>
  );
}
