import { useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage } from '../../shared/components/Status';
import { t } from '../../shared/i18n';
import { setBookmark } from './api';

interface BookmarkButtonProps {
  kind: 'posts' | 'remote-posts';
  id: string;
  initial: boolean;
  /** Se ha quitado de marcadores. */
  onRemoved?: (() => void) | undefined;
}

export function BookmarkButton({ kind, id, initial, onRemoved }: BookmarkButtonProps) {
  const [active, setActive] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = active ? t('post.unbookmark') : t('post.bookmark');

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      await setBookmark(kind, id, !active);
      setActive(!active);
      if (active) onRemoved?.();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={active ? 'action active' : 'action'}
        aria-label={label}
        title={label}
        aria-pressed={active}
        disabled={busy}
        onClick={() => void toggle()}
      >
        <Icon name="bookmark" />
      </button>
      {error && <ErrorMessage message={error} />}
    </>
  );
}
