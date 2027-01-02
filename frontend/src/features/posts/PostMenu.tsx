import { useEffect, useId, useRef, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';

/** Lo que se hace de tarde en tarde con una publicación ajena. */
interface PostMenuProps {
  url: string;
  /** Vuelve a pedir la publicación a su servidor. */
  onRefresh?: (() => Promise<void>) | undefined;
  /** Si cita algo nuestro, le retira el permiso. */
  onRevokeQuote?: (() => Promise<void>) | undefined;
}

export function PostMenu({ url, onRefresh, onRevokeQuote }: PostMenuProps) {
  const list = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [refresh, setRefresh] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  // No se puede deshacer: hay que pulsar dos veces.
  const [sure, setSure] = useState(false);

  async function runRevoke() {
    if (!sure) return setSure(true);
    setError('');
    try {
      await onRevokeQuote!();
      setOpen(false);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function runRefresh() {
    setRefresh('busy');
    setError('');
    try {
      await onRefresh!();
      setRefresh('done');
    } catch (cause) {
      setError(errorMessage(cause));
      setRefresh('idle');
    }
  }

  // Pulsar fuera lo cierra.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <div
      ref={root}
      className="post-menu end"
      // Lo que se pulse dentro no abre la conversación.
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        setOpen(false);
        toggle.current?.focus();
      }}
    >
      <button
        ref={toggle}
        type="button"
        className="action"
        aria-expanded={open}
        aria-controls={list}
        aria-label={t('post.more')}
        title={t('post.more')}
        onClick={() => {
          setCopied(false);
          setRefresh('idle');
          setError('');
          setSure(false);
          setOpen(!open);
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <ul id={list}>
          <li>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(url).then(
                  () => setCopied(true),
                  () => {},
                );
              }}
            >
              <Icon name="link" />
              {copied ? t('post.linkCopied') : t('post.copyLink')}
            </button>
          </li>
          <li>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <Icon name="external" />
              {t('post.openOriginal')}
            </a>
          </li>
          {onRefresh && (
            <li>
              <button
                type="button"
                disabled={refresh === 'busy'}
                onClick={() => void runRefresh()}
              >
                <Icon name="repeat" />
                {refresh === 'done' ? t('post.refreshed') : t('post.refresh')}
              </button>
              {error && <ErrorMessage message={error} />}
            </li>
          )}
          {onRevokeQuote && (
            <li>
              <button type="button" onClick={() => void runRevoke()}>
                <Icon name="eyeOff" />
                {sure ? t('post.revokeQuoteSure') : t('post.revokeQuote')}
              </button>
              {!onRefresh && error && <ErrorMessage message={error} />}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
