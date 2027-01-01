import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';

/** Lo que se hace de tarde en tarde con una publicación ajena. */
export function PostMenu({ url }: { url: string }) {
  const list = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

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
        </ul>
      )}
    </div>
  );
}
