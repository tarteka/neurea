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
import { RelaySettings } from '../federated/RelaySettings';
import { InstanceForm } from '../instance/InstanceForm';
import { AboutForm } from '../about/AboutForm';
import { EmojiForm } from '../instance/EmojiForm';
import { EmojiPicker } from '../../shared/emoji/EmojiPicker';
import { insertAt } from '../../shared/emoji/insert';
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
              <Tabs
                sub
                label="Secciones del perfil"
                tabs={[
                  {
                    id: 'datos',
                    label: 'Datos',
                    content: <ProfileForm profile={profile} />,
                  },
                  {
                    id: 'avatar',
                    label: 'Avatar',
                    content: <AvatarForm profile={profile} />,
                  },
                  {
                    id: 'cabecera',
                    label: 'Cabecera',
                    content: <HeaderForm profile={profile} />,
                  },
                ]}
              />
            ),
          },
          {
            id: 'instancia',
            label: 'Instancia',
            icon: 'server',
            content: (
              <Tabs
                sub
                label="Secciones de la instancia"
                tabs={[
                  { id: 'general', label: 'General', content: <InstanceForm /> },
                  { id: 'acerca', label: 'Acerca de', content: <AboutForm /> },
                  { id: 'emoticonos', label: 'Emoticonos', content: <EmojiForm /> },
                ]}
              />
            ),
          },
          {
            id: 'federacion',
            label: 'Federación',
            icon: 'globe',
            content: (
              <Tabs
                sub
                label="Secciones de la federación"
                tabs={[
                  { id: 'relays', label: 'Relays', content: <RelaySettings /> },
                  { id: 'limpieza', label: 'Limpieza', content: <RetentionForm /> },
                ]}
              />
            ),
          },
          {
            id: 'seguridad',
            label: 'Seguridad',
            icon: 'shield',
            content: (
              <Tabs
                sub
                label="Secciones de seguridad"
                tabs={[
                  { id: 'contrasena', label: 'Contraseña', content: <PasswordForm /> },
                  { id: 'dos-pasos', label: 'Dos pasos', content: <TwoFactorForm /> },
                ]}
              />
            ),
          },
          {
            id: 'apariencia',
            label: 'Apariencia',
            icon: 'palette',
            content: (
              <Tabs
                sub
                label="Secciones de apariencia"
                tabs={[
                  { id: 'tema', label: 'Tema', content: <ThemeForm /> },
                  { id: 'color', label: 'Color', content: <AccentForm /> },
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
      <div className="field">
        <label htmlFor="profile-name">Nombre</label>
        <div className="emoji-field">
          <input
            id="profile-name"
            ref={nameRef}
            value={displayName}
            maxLength={50}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          <EmojiPicker
            target="el nombre"
            onPick={(emoji) =>
              setDisplayName(insertAt(nameRef.current, displayName, emoji))
            }
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="profile-bio">Biografía</label>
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
            target="la biografía"
            onPick={(emoji) => setBio(insertAt(bioRef.current, bio, emoji))}
          />
        </div>
      </div>
      <fieldset className="stack">
        <legend>Campos del perfil</legend>
        <p className="muted">
          Un enlace sale como verificado si esa página enlaza a{' '}
          <code>{`${window.location.origin}/@${profile.username}`}</code> con{' '}
          <code>rel="me"</code>. Se comprueba al guardar.
        </p>
        {fields.map((field, i) => (
          <div key={i} className="actions">
            <div className="emoji-field">
              <input
                ref={(node) => {
                  fieldRefs.current[i] = node;
                }}
                aria-label={`Nombre del campo ${i + 1}`}
                placeholder="Web"
                maxLength={255}
                value={field.name}
                onChange={(event) => change(i, 'name', event.target.value)}
              />
              <EmojiPicker
                target={`el campo ${i + 1}`}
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
        Imagen nueva (JPEG, PNG, WebP o GIF, hasta 5 MB)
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
    <section className="card stack" role="radiogroup" aria-labelledby="theme-title">
      <h2 id="theme-title">Tema</h2>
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
    </section>
  );
}

function AccentForm() {
  const [accent, setAccent] = useState<Accent>(storedAccent);
  return (
    <section className="card stack" role="radiogroup" aria-labelledby="accent-title">
      <h2 id="accent-title">Color</h2>
      <p className="muted">Se guarda en este navegador, como el tema.</p>
      {ACCENTS.map(({ id, label }) => (
        <label key={id} className="choice">
          <input
            type="radio"
            name="accent"
            checked={accent === id}
            onChange={() => {
              setAccent(id);
              applyAccent(id);
            }}
          />
          <span className="swatch" data-accent={id} aria-hidden="true" />
          {label}
        </label>
      ))}
    </section>
  );
}
