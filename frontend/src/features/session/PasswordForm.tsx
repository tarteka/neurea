import { type SubmitEvent, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage } from '../../shared/components/Status';
import { changePassword } from './api';

export function PasswordForm() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const next = String(data.get('next'));
    setMessage('');
    setError('');
    if (next !== String(data.get('repeat'))) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await changePassword(String(data.get('current')), next);
      form.reset();
      setMessage('Contraseña cambiada. Las demás sesiones se han cerrado.');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="password-title">
      <h2 id="password-title">Contraseña</h2>
      <label>
        Contraseña actual
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label>
        Contraseña nueva (12 caracteres como mínimo)
        <input
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
      </label>
      <label>
        Repite la contraseña nueva
        <input name="repeat" type="password" autoComplete="new-password" required />
      </label>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit" disabled={busy}>
        <Icon name="check" />
        Cambiar contraseña
      </button>
    </form>
  );
}
