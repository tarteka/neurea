import { useEffect, useRef } from 'react';
import { Icon } from '../shared/components/Icon';
import { PostComposer } from '../features/posts/PostComposer';
import { announcePublished } from '../features/posts/published';
import { t } from '../shared/i18n';
import { showToast } from '../shared/toast';

interface ComposeDialogProps {
  open: boolean;
  onClose(): void;
}

/** «Nueva publicación». Al cerrar se conserva el borrador. */
export function ComposeDialog({ open, onClose }: ComposeDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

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
            showToast(
              post.visibility === 'direct'
                ? t('compose.messageSent')
                : t('compose.published'),
              { to: `/publicaciones/${post.id}`, label: t('common.view') },
            );
            onClose();
          }}
        />
      </dialog>
    </>
  );
}
