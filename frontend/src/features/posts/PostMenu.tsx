import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';
import { getAccountMeasures, type Measures, setAccountMeasures } from '../moderation/api';
import { isPinned, isThreadMuted, setPinned, setThreadMuted } from './api';

/** Aire entre el menú y el borde de la ventana, y lo mínimo que mide. */
const GAP = 12;
const MIN_HEIGHT = 160;

/** Lo que se abre debajo de la publicación desde el menú. */
export type MenuPanel = 'mention' | 'message' | 'report';

/** Lo que se hace de tarde en tarde con una publicación. */
interface PostMenuProps {
  url: string;
  /** Abre la publicación con su conversación. */
  expandTo: string;
  /** Si hay sesión: la publicación, para silenciar su conversación. */
  threadId?: string | undefined;
  /** Si es propia y pública o no listada: su id, para fijarla en el perfil. */
  pinId?: string | undefined;
  onPinChange?: (() => void) | undefined;
  /** Si hay sesión y es ajena. */
  author?:
    | {
        id: string;
        handle: string;
        onPanel(panel: MenuPanel): void;
        onHidden(measure: 'silenced' | 'blocked'): void;
      }
    | undefined;
  /** Enlace a la publicación en su servidor. */
  original?: boolean;
  /** Vuelve a pedir la publicación a su servidor. */
  onRefresh?: (() => Promise<void>) | undefined;
  /** Si cita algo nuestro, le retira el permiso. */
  onRevokeQuote?: (() => Promise<void>) | undefined;
}

export function PostMenu(props: PostMenuProps) {
  const { url, expandTo, threadId, pinId, author, onRefresh, onRevokeQuote } = props;
  const list = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [refresh, setRefresh] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  // Lo que no se puede deshacer: hay que pulsar dos veces.
  const [sure, setSure] = useState<'quote' | 'block' | null>(null);
  // Como está ahora; hasta saberlo, esas opciones esperan.
  const [muted, setMuted] = useState<boolean | null>(null);
  const [measures, setMeasures] = useState<Measures | null>(null);
  const [pinned, setPinnedState] = useState<boolean | null>(null);

  async function run(action: () => Promise<void>) {
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  const runRevoke = () => {
    if (sure !== 'quote') return setSure('quote');
    void run(async () => {
      await onRevokeQuote!();
      setOpen(false);
    });
  };

  async function runRefresh() {
    setRefresh('busy');
    await run(async () => {
      await onRefresh!();
      setRefresh('done');
    });
    setRefresh((current) => (current === 'busy' ? 'idle' : current));
  }

  const toggleThread = () =>
    run(async () => {
      await setThreadMuted(threadId!, !muted);
      setMuted(!muted);
    });

  const togglePin = () =>
    run(async () => {
      await setPinned(pinId!, !pinned);
      setPinnedState(!pinned);
      setOpen(false);
      props.onPinChange?.();
    });

  function toggleMeasure(measure: 'silenced' | 'blocked') {
    const on = !measures![measure];
    // Bloquear corta los seguimientos.
    if (measure === 'blocked' && on && sure !== 'block') return setSure('block');
    void run(async () => {
      const next = { ...measures!, [measure]: on };
      await setAccountMeasures(author!.id, next);
      setMeasures(next);
      setSure(null);
      if (!on) return;
      setOpen(false);
      author!.onHidden(measure);
    });
  }

  function show(panel: MenuPanel) {
    setOpen(false);
    author!.onPanel(panel);
  }

  // Al abrirlo se pregunta cómo está: puede haber cambiado desde otra publicación.
  const authorId = author?.id;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const failed = (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    };
    if (threadId) isThreadMuted(threadId, controller.signal).then(setMuted, failed);
    if (pinId) isPinned(pinId, controller.signal).then(setPinnedState, failed);
    if (authorId) {
      getAccountMeasures(authorId, controller.signal).then(setMeasures, failed);
    }
    return () => controller.abort();
  }, [open, threadId, pinId, authorId]);

  // Siempre a la vista: hacia donde quepa y, si no cabe en ningún lado, con desplazamiento.
  useLayoutEffect(() => {
    const items = menu.current;
    if (!open || !items) return;
    const button = toggle.current!.getBoundingClientRect();
    const below = window.innerHeight - button.bottom - GAP;
    const above = button.top - GAP;
    const up = items.scrollHeight > below && above > below;
    items.classList.toggle('up', up);
    items.style.maxHeight = `${Math.max(up ? above : below, MIN_HEIGHT)}px`;
  }, [open]);

  // Pulsar fuera lo cierra.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const handle = author && `@${author.handle}`;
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
          setSure(null);
          setMuted(null);
          setMeasures(null);
          setPinnedState(null);
          setOpen(!open);
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <ul ref={menu} id={list}>
          <li>
            <Link to={expandTo} onClick={() => setOpen(false)}>
              <Icon name="thread" />
              {t('post.expand')}
            </Link>
          </li>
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
          {props.original && (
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
          )}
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
            </li>
          )}
          {onRevokeQuote && (
            <li>
              <button type="button" onClick={runRevoke}>
                <Icon name="eyeOff" />
                {sure === 'quote' ? t('post.revokeQuoteSure') : t('post.revokeQuote')}
              </button>
            </li>
          )}
          {pinId && (
            <li>
              <button
                type="button"
                disabled={pinned === null}
                onClick={() => void togglePin()}
              >
                <Icon name="pin" />
                {pinned ? t('post.unpin') : t('post.pin')}
              </button>
            </li>
          )}
          {threadId && (
            <li className="separated">
              <button
                type="button"
                disabled={muted === null}
                onClick={() => void toggleThread()}
              >
                <Icon name="bell" />
                {muted ? t('post.unmuteThread') : t('post.muteThread')}
              </button>
            </li>
          )}
          {author && (
            <>
              <li className="separated">
                <button type="button" onClick={() => show('mention')}>
                  <Icon name="at" />
                  {t('post.mention', { handle })}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => show('message')}>
                  <Icon name="mail" />
                  {t('post.message', { handle })}
                </button>
              </li>
              <li className="separated danger">
                <button
                  type="button"
                  disabled={!measures}
                  onClick={() => toggleMeasure('silenced')}
                >
                  <Icon name="eyeOff" />
                  {measures?.silenced
                    ? t('post.unsilence', { handle })
                    : t('post.silence', { handle })}
                </button>
              </li>
              <li className="danger">
                <button
                  type="button"
                  disabled={!measures}
                  onClick={() => toggleMeasure('blocked')}
                >
                  <Icon name="shield" />
                  {sure === 'block'
                    ? t('post.blockSure')
                    : measures?.blocked
                      ? t('post.unblock', { handle })
                      : t('post.block', { handle })}
                </button>
              </li>
              <li className="danger">
                <button type="button" onClick={() => show('report')}>
                  <Icon name="warning" />
                  {t('post.report', { handle })}
                </button>
              </li>
              <li className="separated">
                <Link to="/moderacion?tab=filtros" onClick={() => setOpen(false)}>
                  <Icon name="settings" />
                  {t('post.filterWords')}
                </Link>
              </li>
            </>
          )}
          {error && (
            <li>
              <ErrorMessage message={error} />
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
