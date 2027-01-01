import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { Avatar } from '../../shared/components/Avatar';
import { RemoteHtml } from '../../shared/components/RemoteHtml';
import { ErrorMessage } from '../../shared/components/Status';
import { ProfileFields } from '../profile/ProfileFields';
import { AccountModeration } from '../moderation/AccountModeration';
import { type Account, setFollower, setFollowing } from './api';
import { ConfirmButton } from '../../shared/components/ConfirmButton';

const LABELS = {
  none: 'Seguir',
  pending: 'Cancelar solicitud',
  accepted: 'Dejar de seguir',
};

interface AccountCardProps {
  account: Account;
  onChange(account: Account): void;
  /** En su propia página se muestra la biografía y el nombre es el título. */
  full?: boolean;
}

export function AccountCard({ account, onChange, full = false }: AccountCardProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [moderating, setModerating] = useState(false);
  const name = account.displayName || account.handle;

  const toggle = () =>
    change(() => setFollowing(account.id, account.following === 'none'));

  async function change(action: () => Promise<Account>) {
    setBusy(true);
    setError('');
    try {
      onChange(await action());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const followButton = !account.blocked && (
    <button
      type="button"
      className={account.following === 'none' ? 'primary' : ''}
      disabled={busy}
      onClick={() => void toggle()}
    >
      {LABELS[account.following]}
    </button>
  );

  const removeButton = account.followsYou && (
    <ConfirmButton
      label="Expulsar"
      question="¿Que deje de seguirte?"
      onConfirm={async () => onChange(await setFollower(account.id, false))}
    />
  );

  return (
    <article className={full ? 'card stack' : 'card account-row'}>
      {full && account.headerUrl && (
        <img
          className="header-image"
          src={account.headerUrl}
          alt=""
          referrerPolicy="no-referrer"
        />
      )}
      <div className="profile">
        <Avatar url={account.avatarUrl} name={name} size={full ? 'large' : 'normal'} />
        <div>
          {full ? (
            <h1>{name}</h1>
          ) : (
            <Link to={`/cuentas/${account.id}`}>
              <strong>{name}</strong>
            </Link>
          )}
          <p className="muted">
            @{account.handle}
            {full && (
              <a
                className="action server-link"
                href={account.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ver en su servidor"
                title="Ver en su servidor"
              >
                <Icon name="external" />
              </a>
            )}
          </p>
          {full && account.followsYou && <span className="state-tag">Te sigue</span>}
        </div>
        {full && (
          <div className="profile-actions">
            {followButton}
            {removeButton}
            <button
              type="button"
              aria-expanded={moderating}
              onClick={() => setModerating(!moderating)}
            >
              Moderar
            </button>
          </div>
        )}
      </div>
      {!full && account.followsYou && <span className="state-tag">Te sigue</span>}
      {full && <RemoteHtml html={account.bioHtml} />}
      {full && <ProfileFields fields={account.fields} />}
      {account.following === 'pending' && (
        <p role="status">Solicitud enviada, pendiente de respuesta.</p>
      )}
      {!full && followButton}
      {account.followRequest && (
        <div className="actions">
          <span>Quiere seguirte.</span>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void change(() => setFollower(account.id, true))}
          >
            Aceptar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void change(() => setFollower(account.id, false))}
          >
            Rechazar
          </button>
        </div>
      )}
      {!full && removeButton}
      {full && account.blocked && <p role="status">Cuenta bloqueada.</p>}
      {full && moderating && (
        <AccountModeration
          accountId={account.id}
          onSaved={({ blocked }) =>
            onChange({
              ...account,
              blocked,
              ...(blocked && {
                following: 'none',
                followsYou: false,
                followRequest: false,
              }),
            })
          }
        />
      )}
      {error && <ErrorMessage message={error} />}
    </article>
  );
}
