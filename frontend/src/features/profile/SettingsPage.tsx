import { type ChangeEvent, type SubmitEvent, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Avatar } from '../../shared/components/Avatar';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { Icon } from '../../shared/components/Icon';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import {
  type Accent,
  ACCENTS,
  applyAccent,
  applyTheme,
  storedAccent,
  storedTheme,
  type Theme,
} from '../../shared/theme';
import { AppsList } from '../apps/AppsList';
import { RelaySettings } from '../federated/RelaySettings';
import { InstanceForm } from '../instance/InstanceForm';
import { AboutForm } from '../about/AboutForm';
import { PushToggle } from '../notifications/PushToggle';
import { BotsForm } from '../instance/BotsForm';
import { EmojiForm } from '../instance/EmojiForm';
import { EmojiPicker } from '../../shared/emoji/EmojiPicker';
import { insertAt } from '../../shared/emoji/insert';
import { RetentionForm } from '../instance/RetentionForm';
import { PasswordForm } from '../session/PasswordForm';
import { TwoFactorForm } from '../session/TwoFactorForm';
import { useSession } from '../session/session-context';
import {
  type Profile,
  type QuotePolicy,
  removeAvatar,
  removeHeader,
  updateProfile,
  uploadAvatar,
  uploadHeader,
} from './api';
import { useProfile } from './profile-context';

import { t } from '../../shared/i18n';
import { LanguagePicker } from './LanguagePicker';
import { Picker } from '../../shared/components/Picker';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const MAX_FIELDS = 4;

export function SettingsPage() {
  useDocumentTitle(t('nav.settings'));
  const { status } = useSession();
  const { profile, error, reload } = useProfile();

  if (status === 'loading') return <Loading />;
  if (status === 'anonymous') {
    return <Navigate to="/acceso" state={{ from: '/configuracion' }} replace />;
  }
  if (!profile) {
    return error ? <ErrorMessage message={error} onRetry={reload} /> : <Loading />;
  }
  return (
    <>
      <h1>{t('nav.settings')}</h1>
      <Tabs
        label={t('settings.sections')}
        tabs={[
          {
            id: 'perfil',
            label: t('nav.profile'),
            icon: 'user',
            content: (
              <Tabs
                sub
                label={t('settings.profileSections')}
                tabs={[
                  {
                    id: 'datos',
                    label: t('settings.data'),
                    content: <ProfileForm profile={profile} />,
                  },
                  {
                    id: 'avatar',
                    label: t('settings.avatar'),
                    content: <AvatarForm profile={profile} />,
                  },
                  {
                    id: 'cabecera',
                    label: t('settings.header'),
                    content: <HeaderForm profile={profile} />,
                  },
                ]}
              />
            ),
          },
          {
            id: 'instancia',
            label: t('instance.title'),
            icon: 'server',
            content: (
              <Tabs
                sub
                label={t('settings.instanceSections')}
                tabs={[
                  {
                    id: 'general',
                    label: t('settings.general'),
                    content: <InstanceForm />,
                  },
                  { id: 'acerca', label: t('nav.about'), content: <AboutForm /> },
                  {
                    id: 'emoticonos',
                    label: t('settings.emojis'),
                    content: <EmojiForm />,
                  },
                ]}
              />
            ),
          },
          {
            id: 'federacion',
            label: t('settings.federation'),
            icon: 'globe',
            content: (
              <Tabs
                sub
                label={t('settings.federationSections')}
                tabs={[
                  {
                    id: 'relays',
                    label: t('settings.relays'),
                    content: <RelaySettings />,
                  },
                  { id: 'bots', label: t('bots.title'), content: <BotsForm /> },
                  {
                    id: 'limpieza',
                    label: t('retention.title'),
                    content: <RetentionForm />,
                  },
                ]}
              />
            ),
          },
          {
            id: 'seguridad',
            label: t('settings.security'),
            icon: 'shield',
            content: (
              <Tabs
                sub
                label={t('settings.securitySections')}
                tabs={[
                  {
                    id: 'contrasena',
                    label: t('login.password'),
                    content: <PasswordForm />,
                  },
                  {
                    id: 'dos-pasos',
                    label: t('settings.twoSteps'),
                    content: <TwoFactorForm />,
                  },
                  { id: 'aplicaciones', label: t('apps.tab'), content: <AppsList /> },
                ]}
              />
            ),
          },
          {
            id: 'apariencia',
            label: t('settings.appearance'),
            icon: 'palette',
            content: (
              <Tabs
                sub
                label={t('settings.appearanceSections')}
                tabs={[
                  { id: 'tema', label: t('settings.theme'), content: <ThemeForm /> },
                  { id: 'color', label: t('settings.color'), content: <AccentForm /> },
                  {
                    id: 'idioma',
                    label: t('settings.language'),
                    content: <LanguageForm />,
                  },
                  {
                    id: 'avisos',
                    label: t('notifications.title'),
                    content: <PushToggle />,
                  },
                ]}
              />
            ),
          },
        ]}
      />
    </>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { setProfile } = useProfile();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [manual, setManual] = useState(profile.manuallyApprovesFollowers);
  const [quotePolicy, setQuotePolicy] = useState(profile.quotePolicy);
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState(() =>
    profile.fields.map(({ name, value }) => ({ name, value })),
  );
  const change = (at: number, key: 'name' | 'value', text: string) =>
    setFields((all) => all.map((f, i) => (i === at ? { ...f, [key]: text } : f)));
  const [error, setError] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  const fieldRefs = useRef<(HTMLInputElement | null)[]>([]);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      setProfile(
        await updateProfile({
          displayName,
          bio,
          manuallyApprovesFollowers: manual,
          quotePolicy,
          fields,
        }),
      );
      setMessage(t('settings.profileSaved'));
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="profile-title">
      <h2 id="profile-title">{t('nav.profile')}</h2>
      <section className="group stack" aria-labelledby="profile-you">
        <h3 id="profile-you">{t('settings.aboutYou')}</h3>
        <div className="field">
          <label htmlFor="profile-name">{t('settings.name')}</label>
          <div className="emoji-field">
            <input
              id="profile-name"
              ref={nameRef}
              value={displayName}
              maxLength={50}
              onChange={(event) => setDisplayName(event.target.value)}
            />
            <EmojiPicker
              target={t('emoji.forName')}
              onPick={(emoji) =>
                setDisplayName(insertAt(nameRef.current, displayName, emoji))
              }
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="profile-bio">{t('settings.bio')}</label>
          <div className="emoji-field">
            <textarea
              id="profile-bio"
              ref={bioRef}
              rows={4}
              value={bio}
              maxLength={500}
              onChange={(event) => setBio(event.target.value)}
            />
            <EmojiPicker
              target={t('emoji.forBio')}
              onPick={(emoji) => setBio(insertAt(bioRef.current, bio, emoji))}
            />
          </div>
        </div>
      </section>
      <section className="group stack" aria-labelledby="profile-fields">
        <h3 id="profile-fields">{t('settings.fields')}</h3>
        <p className="muted">
          {t('settings.verifyBefore')}{' '}
          <code>{`${window.location.origin}/@${profile.username}`}</code>{' '}
          {t('settings.verifyWith')} <code>rel="me"</code>. {t('settings.verifyAfter')}
        </p>
        {fields.map((field, i) => (
          <div key={i} className="actions profile-field">
            <div className="emoji-field">
              <input
                ref={(node) => {
                  fieldRefs.current[i] = node;
                }}
                aria-label={t('settings.fieldName', { n: i + 1 })}
                placeholder="Web"
                maxLength={255}
                value={field.name}
                onChange={(event) => change(i, 'name', event.target.value)}
              />
              <EmojiPicker
                target={t('emoji.forField', { n: i + 1 })}
                onPick={(emoji) =>
                  change(
                    i,
                    'name',
                    insertAt(fieldRefs.current[i] ?? null, field.name, emoji),
                  )
                }
              />
            </div>
            <input
              aria-label={t('settings.fieldValue', { n: i + 1 })}
              placeholder="https://…"
              maxLength={255}
              value={field.value}
              onChange={(event) => change(i, 'value', event.target.value)}
            />
            {profile.fields.some(
              (saved) => saved.verifiedAt && saved.value === field.value,
            ) && <span>✓ {t('profile.verified')}</span>}
            <button
              type="button"
              aria-label={t('settings.fieldRemove', { n: i + 1 })}
              onClick={() => setFields((all) => all.filter((_, at) => at !== i))}
            >
              {t('common.remove')}
            </button>
          </div>
        ))}
        {fields.length < MAX_FIELDS ? (
          <button
            type="button"
            onClick={() => setFields((all) => [...all, { name: '', value: '' }])}
          >
            {t('settings.fieldAdd')}
          </button>
        ) : (
          <p className="muted">{t('settings.fieldsFull', { max: MAX_FIELDS })}</p>
        )}
      </section>
      <section className="group stack" aria-labelledby="profile-audience">
        <h3 id="profile-audience">{t('settings.audience')}</h3>
        <label className="choice">
          <input
            type="checkbox"
            checked={manual}
            onChange={(event) => setManual(event.target.checked)}
          />
          {t('settings.approve')}
        </label>
        <div className="field">
          <label htmlFor="profile-quotes">{t('settings.quotePolicy')}</label>
          <select
            id="profile-quotes"
            value={quotePolicy}
            onChange={(event) => setQuotePolicy(event.target.value as QuotePolicy)}
          >
            <option value="anyone">{t('settings.quoteAnyone')}</option>
            <option value="followers">{t('settings.quoteFollowers')}</option>
            <option value="nobody">{t('settings.quoteNobody')}</option>
          </select>
          <p className="muted">{t('settings.quoteHint')}</p>
        </div>
      </section>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit">
        <Icon name="check" />
        {t('common.save')}
      </button>
    </form>
  );
}

function AvatarForm({ profile }: { profile: Profile }) {
  const { setProfile } = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<Profile>) {
    setBusy(true);
    setError('');
    try {
      setProfile(await action());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    // Permite volver a elegir el mismo archivo.
    input.value = '';
    if (!file) return;
    if (file.size > MAX_AVATAR_BYTES) setError(t('instance.tooBig'));
    else void run(() => uploadAvatar(file));
  }

  return (
    <section className="card stack" aria-labelledby="avatar-title">
      <h2 id="avatar-title">{t('settings.avatar')}</h2>
      <Avatar
        url={profile.avatarUrl}
        name={profile.displayName || profile.username}
        size="large"
      />
      <label>
        {t('settings.avatarNew')}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={choose}
          disabled={busy}
        />
      </label>
      {profile.avatarUrl && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await removeAvatar();
              return { ...profile, avatarUrl: null };
            })
          }
        >
          {t('settings.removeAvatar')}
        </button>
      )}
      {error && <ErrorMessage message={error} />}
    </section>
  );
}

function HeaderForm({ profile }: { profile: Profile }) {
  const { setProfile } = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<Profile>) {
    setBusy(true);
    setError('');
    try {
      setProfile(await action());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_AVATAR_BYTES) setError(t('instance.tooBig'));
    else void run(() => uploadHeader(file));
  }

  return (
    <section className="card stack" aria-labelledby="header-title">
      <h2 id="header-title">{t('settings.headerImage')}</h2>
      {profile.headerUrl && (
        <img className="header-image" src={profile.headerUrl} alt="" />
      )}
      <label>
        {t('settings.headerNew')}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={choose}
          disabled={busy}
        />
      </label>
      {profile.headerUrl && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await removeHeader();
              return { ...profile, headerUrl: null };
            })
          }
        >
          {t('settings.removeHeader')}
        </button>
      )}
      {error && <ErrorMessage message={error} />}
    </section>
  );
}

function ThemeForm() {
  const [theme, setTheme] = useState<Theme>(storedTheme);
  return (
    <section className="card stack" aria-labelledby="theme-title">
      <h2 id="theme-title">{t('settings.theme')}</h2>
      <Picker<Theme>
        label={t('settings.theme')}
        value={theme}
        choices={[
          { value: 'system', name: t('theme.system'), mark: <Icon name="monitor" /> },
          { value: 'light', name: t('theme.light'), mark: <Icon name="sun" /> },
          { value: 'dark', name: t('theme.dark'), mark: <Icon name="moon" /> },
        ]}
        onPick={(value) => {
          setTheme(value);
          applyTheme(value);
        }}
      />
    </section>
  );
}

function LanguageForm() {
  return (
    <section className="card stack" aria-labelledby="language-title">
      <h2 id="language-title">{t('settings.language')}</h2>
      <LanguagePicker />
    </section>
  );
}

function AccentForm() {
  const [accent, setAccent] = useState<Accent>(storedAccent);
  return (
    <section className="card stack" aria-labelledby="accent-title">
      <h2 id="accent-title">{t('settings.color')}</h2>
      <Picker
        label={t('settings.color')}
        value={accent}
        choices={ACCENTS.map(({ id, label }) => ({
          value: id,
          name: label,
          mark: <span className="swatch" data-accent={id} aria-hidden="true" />,
        }))}
        onPick={(value) => {
          setAccent(value);
          applyAccent(value);
        }}
      />
    </section>
  );
}
