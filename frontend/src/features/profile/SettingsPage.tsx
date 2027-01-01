import { type ChangeEvent, type SubmitEvent, useState } from 'react';
import { Navigate } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Avatar } from '../../shared/components/Avatar';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { Icon } from '../../shared/components/Icon';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { applyTheme, storedTheme, type Theme } from '../../shared/theme';
import { RelaySettings } from '../federated/RelaySettings';
import { InstanceForm } from '../instance/InstanceForm';
import { RetentionForm } from '../instance/RetentionForm';
import { PasswordForm } from '../session/PasswordForm';
import { TwoFactorForm } from '../session/TwoFactorForm';
import { useSession } from '../session/session-context';
import {
  type Profile,
  removeAvatar,
  removeHeader,
  updateProfile,
  uploadAvatar,
  uploadHeader,
} from './api';
import { useProfile } from './profile-context';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export function SettingsPage() {
  useDocumentTitle('Configuración');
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
      <h1>Configuración</h1>
      <Tabs
        label="Secciones de la configuración"
        tabs={[
          {
            id: 'perfil',
            label: 'Perfil',
            icon: 'user',
            content: (
              <>
                <ProfileForm profile={profile} />
                <AvatarForm profile={profile} />
                <HeaderForm profile={profile} />
              </>
            ),
          },
          {
            id: 'instancia',
            label: 'Instancia',
            icon: 'server',
            content: <InstanceForm />,
          },
          {
            id: 'federacion',
            label: 'Federación',
            icon: 'globe',
            content: (
              <>
                <RelaySettings />
                <RetentionForm />
              </>
            ),
          },
          {
            id: 'seguridad',
            label: 'Seguridad',
            icon: 'shield',
            content: (
              <>
                <PasswordForm />
                <TwoFactorForm />
              </>
            ),
          },
          {
            id: 'apariencia',
            label: 'Apariencia',
            icon: 'palette',
            content: <ThemeForm />,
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
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState(() =>
    Array.from({ length: 4 }, (_, i) => ({
      name: profile.fields[i]?.name ?? '',
      value: profile.fields[i]?.value ?? '',
    })),
  );
  const change = (at: number, key: 'name' | 'value', text: string) =>
    setFields((all) => all.map((f, i) => (i === at ? { ...f, [key]: text } : f)));
  const [error, setError] = useState('');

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
          fields,
        }),
      );
      setMessage('Perfil guardado.');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="profile-title">
      <h2 id="profile-title">Perfil</h2>
      <label>
        Nombre
        <input
          value={displayName}
          maxLength={50}
          onChange={(event) => setDisplayName(event.target.value)}
        />
      </label>
      <label>
        Biografía
        <textarea
          rows={4}
          value={bio}
          maxLength={500}
          onChange={(event) => setBio(event.target.value)}
        />
      </label>
      <fieldset className="stack">
        <legend>Campos del perfil</legend>
        <p className="muted">
          Un enlace sale como verificado si esa página enlaza a{' '}
          <code>{`${window.location.origin}/@${profile.username}`}</code> con{' '}
          <code>rel="me"</code>. Se comprueba al guardar.
        </p>
        {fields.map((field, i) => (
          <div key={i} className="actions">
            <input
              aria-label={`Nombre del campo ${i + 1}`}
              placeholder="Web"
              maxLength={255}
              value={field.name}
              onChange={(event) => change(i, 'name', event.target.value)}
            />
            <input
              aria-label={`Valor del campo ${i + 1}`}
              placeholder="https://…"
              maxLength={255}
              value={field.value}
              onChange={(event) => change(i, 'value', event.target.value)}
            />
            {profile.fields.some(
              (saved) => saved.verifiedAt && saved.value === field.value,
            ) && <span>✓ verificado</span>}
          </div>
        ))}
      </fieldset>
      <label className="choice">
        <input
          type="checkbox"
          checked={manual}
          onChange={(event) => setManual(event.target.checked)}
        />
        Aprobar a mano a quien quiera seguirme
      </label>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit">
        <Icon name="check" />
        Guardar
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
    if (file.size > MAX_AVATAR_BYTES) setError('La imagen no puede superar 5 MB.');
    else void run(() => uploadAvatar(file));
  }

  return (
    <section className="card stack" aria-labelledby="avatar-title">
      <h2 id="avatar-title">Avatar</h2>
      <Avatar
        url={profile.avatarUrl}
        name={profile.displayName || profile.username}
        size="large"
      />
      <label>
        Imagen nueva (JPEG, PNG o WebP, hasta 5 MB)
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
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
          Quitar avatar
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
    if (file.size > MAX_AVATAR_BYTES) setError('La imagen no puede superar 5 MB.');
    else void run(() => uploadHeader(file));
  }

  return (
    <section className="card stack" aria-labelledby="header-title">
      <h2 id="header-title">Imagen de cabecera</h2>
      {profile.headerUrl && (
        <img className="header-image" src={profile.headerUrl} alt="" />
      )}
      <label>
        Imagen nueva (se recorta a 1500 × 500)
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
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
          Quitar cabecera
        </button>
      )}
      {error && <ErrorMessage message={error} />}
    </section>
  );
}

function ThemeForm() {
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const options: [Theme, string][] = [
    ['system', 'El del sistema'],
    ['light', 'Claro'],
    ['dark', 'Oscuro'],
  ];
  return (
    <fieldset className="card">
      <legend>Tema</legend>
      {options.map(([value, label]) => (
        <label key={value} className="choice">
          <input
            type="radio"
            name="theme"
            checked={theme === value}
            onChange={() => {
              setTheme(value);
              applyTheme(value);
            }}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
