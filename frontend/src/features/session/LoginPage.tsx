import { type SubmitEvent, useState } from 'react';
import { errorMessage, ApiError } from '../../shared/api/client';
import { SourceLink } from '../../shared/components/SourceLink';
import { ErrorMessage } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { DEFAULT_LOGO, useInstance } from '../../shared/instance';
import { useSession } from './session-context';

/** Lo único que se ve sin sesión. */
export function LoginPage() {
  const { login } = useSession();
  const { name, description, logoUrl } = useInstance();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useDocumentTitle('Acceder');

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await login(String(data.get('username')), String(data.get('password')));
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'Usuario o contraseña incorrectos.'
          : errorMessage(cause),
      );
      setBusy(false);
    }
  }

  return (
    <main className="welcome">
      <section className="hero">
        <img src={logoUrl ?? DEFAULT_LOGO} alt="" width="88" height="88" />
        <h1>{name}</h1>
        {description && <p className="lead">{description}</p>}
        <p>
          Una red social conectada con otras instancias del Fediverso mediante el
          protocolo ActivityPub.
        </p>
        <SourceLink />
      </section>
      <form className="card stack" onSubmit={submit} aria-label="Acceder">
        <h2>Acceder</h2>
        <label>
          Usuario
          <input name="username" autoComplete="username" autoCapitalize="none" required />
        </label>
        <label>
          Contraseña
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <ErrorMessage message={error} />}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
