import { ZoomAvatar } from '../posts/ZoomAvatar';
import { FOLLOW_LABELS } from './labels';
import { AccountHover } from './AccountHover';
import { BotTag } from '../../shared/components/BotTag';
import { Emojified } from '../../shared/emoji/Emojified';
import { type ReactElement, useState } from 'react';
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
import { t } from '../../shared/i18n';

interface AccountCardProps {
  account: Account;
  onChange(account: Account): void;
  /** En su propia página se muestra la biografía y el nombre es el título. */
  full?: boolean;
  /** Dato junto al usuario, como la fecha de un aviso. */
  meta?: string;
  /** Enseña la tarjeta al pasar el ratón, donde la fila no dice quién es. */
  hover?: boolean;
}

export function AccountCard(props: AccountCardProps) {
  const { account, onChange, full = false, meta, hover = false } = props;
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

  const hovered = (child: ReactElement) =>
    hover ? <AccountHover id={account.id}>{child}</AccountHover> : child;

  const tags = (
    <>
      <BotTag bot={account.bot} />
      {account.followsYou && <span className="state-tag">{t('account.followsYou')}</span>}
      {account.following === 'pending' && (
        <span className="state-tag" role="status" title={t('account.pending')}>
          {t('account.requested')}
        </span>
      )}
    </>
  );

  const followButton = !account.blocked && (
    <button
      type="button"
      className={account.following === 'none' ? 'primary' : ''}
      disabled={busy}
      onClick={() => void toggle()}
    >
      {FOLLOW_LABELS[account.following]}
    </button>
  );

  const removeButton = account.followsYou && (
    <ConfirmButton
      label={t('account.removeFollower')}
      question={t('account.removeQuestion')}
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
        {full ? (
          <ZoomAvatar url={account.avatarUrl} name={name} />
        ) : (
          hovered(<Avatar url={account.avatarUrl} />)
        )}
        <div>
          {full ? (
            <div className="name-row">
              <h1>
                <Emojified text={name} emojis={account.emojis ?? []} />
              </h1>
              {tags}
            </div>
          ) : (
            hovered(
              <Link to={`/cuentas/${account.id}`}>
                <strong>
                  <Emojified text={name} emojis={account.emojis ?? []} />
                </strong>
              </Link>,
            )
          )}
          <p className="muted">
            @{account.handle}
            {meta && <span className="account-meta">{meta}</span>}
            {full && (
              <a
                className="action server-link"
                href={account.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('account.viewOnServer')}
                title={t('account.viewOnServer')}
              >
                <Icon name="external" />
              </a>
            )}
          </p>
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
              {t('account.moderate')}
            </button>
          </div>
        )}
      </div>
      {!full && tags}
      {full && <RemoteHtml html={account.bioHtml} />}
      {full && <ProfileFields fields={account.fields} emojis={account.emojis ?? []} />}
      {!full && followButton}
      {account.followRequest && (
        <div className="actions">
          <span>{t('account.wantsToFollow')}</span>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void change(() => setFollower(account.id, true))}
          >
            {t('account.accept')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void change(() => setFollower(account.id, false))}
          >
            {t('account.reject')}
          </button>
        </div>
      )}
      {!full && removeButton}
      {full && account.blocked && <p role="status">{t('account.blocked')}</p>}
      {full && moderating && (
        <AccountModeration
          accountId={account.id}
          domain={account.handle.split('@')[1] ?? ''}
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
