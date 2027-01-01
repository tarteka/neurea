import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon } from '../shared/components/Icon';
import type { Post } from '../features/posts/api';
import { PostComposer } from '../features/posts/PostComposer';
import { announcePublished } from '../features/posts/published';
import { t } from '../shared/i18n';

interface ComposeDialogProps {
  open: boolean;
  onClose(): void;
}

/** «Nueva publicación». Al cerrar se conserva el borrador. */
export function ComposeDialog({ open, onClose }: ComposeDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { key } = useLocation();
  // El aviso dura hasta que se cambia de página.
  const [sent, setSent] = useState<{ post: Post; key: string } | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!open) element.close();
    else if (!element.open) {
      element.showModal();
      element.querySelector('textarea')?.focus();
    }
  }, [open]);

  return (
    <>
      <dialog
        ref={dialog}
        className="compose-dialog"
        aria-label={t('nav.newPost')}
        onClose={onClose}
      >
        <header>
          <h2>{t('nav.newPost')}</h2>
          <button
            type="button"
            className="action"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <PostComposer
          onPublished={(post) => {
            announcePublished(post);
            setSent({ post, key });
            onClose();
          }}
        />
      </dialog>
      {sent?.key === key && (
        <p role="status" className="toast">
          {sent.post.visibility === 'direct'
            ? t('compose.messageSent')
            : t('compose.published')}{' '}
          <Link to={`/publicaciones/${sent.post.id}`}>{t('common.view')}</Link>
        </p>
      )}
    </>
  );
}
