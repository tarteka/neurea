import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Avatar } from '../../shared/components/Avatar';
import { BotTag } from '../../shared/components/BotTag';
import { RemoteHtml } from '../../shared/components/RemoteHtml';
import { ErrorMessage } from '../../shared/components/Status';
import { Emojified } from '../../shared/emoji/Emojified';
import { t } from '../../shared/i18n';
import { ProfileFields } from '../profile/ProfileFields';
import { useSession } from '../session/session-context';
import { CLOSE_AFTER, OPEN_AFTER } from './hover-delays';
import { type Account, getAccount, setFollowing } from './api';
import { FOLLOW_LABELS } from './labels';

/**
 * Al pasar el ratón por una cuenta, una tarjeta con su perfil y el botón de seguir.
 * Con teclado o en pantalla táctil se llega a lo mismo entrando en el perfil.
 */
export function AccountHover({ id, children }: { id: string; children: ReactNode }) {
  const { status } = useSession();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function later(next: boolean) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), next ? OPEN_AFTER : CLOSE_AFTER);
  }

  if (status !== 'authenticated') return children;
  return (
    <div
      className="account-hover"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') later(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') later(false);
      }}
    >
      {children}
      {open && <HoverCard id={id} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** La tarjeta de una cuenta; dónde sale lo dice quien la abre. */
export function HoverCard({
  id,
  style,
  onClose,
}: {
  id: string;
  style?: CSSProperties;
  onClose(): void;
}) {
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const controller = new AbortController();
    // Se pide cada vez: puede haber cambiado desde otra tarjeta.
    getAccount(id, controller.signal).then(setAccount, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', escape);
    return () => {
      controller.abort();
      document.removeEventListener('keydown', escape);
    };
  }, [id]);

  async function toggle(current: Account) {
    setBusy(true);
    setError('');
    try {
      setAccount(await setFollowing(current.id, current.following === 'none'));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!account) return null;
  const name = account.displayName || account.handle;
  return (
    <div
      className="hover-card"
      style={style}
      // Pulsar en la tarjeta no abre la publicación que tiene debajo.
      onClick={(event) => event.stopPropagation()}
    >
      <div className="stack">
        <Link to={`/cuentas/${account.id}`} className="hover-who">
          <Avatar url={account.avatarUrl} name={name} />
          <span>
            <strong>
              <Emojified text={name} emojis={account.emojis ?? []} />
            </strong>
            <span className="muted">@{account.handle}</span>
          </span>
        </Link>
        <BotTag bot={account.bot} />
        {account.followsYou && (
          <span className="state-tag">{t('account.followsYou')}</span>
        )}
        {account.bioHtml && (
          <div className="hover-bio">
            <RemoteHtml html={account.bioHtml} />
          </div>
        )}
        <ProfileFields
          fields={account.fields.slice(0, 2)}
          emojis={account.emojis ?? []}
        />
        {error && <ErrorMessage message={error} />}
        {!account.blocked && (
          <button
            type="button"
            className={account.following === 'none' ? 'primary' : ''}
            disabled={busy}
            onClick={() => void toggle(account)}
          >
            {FOLLOW_LABELS[account.following]}
          </button>
        )}
      </div>
    </div>
  );
}
