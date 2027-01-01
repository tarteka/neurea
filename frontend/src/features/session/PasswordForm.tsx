import { type SubmitEvent, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage } from '../../shared/components/Status';
import { changePassword } from './api';
import { t } from '../../shared/i18n';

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
      setError(t('password.mismatch'));
      return;
    }
    setBusy(true);
    try {
      await changePassword(String(data.get('current')), next);
      form.reset();
      setMessage(t('password.changed'));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="password-title">
      <h2 id="password-title">{t('login.password')}</h2>
      <label>
        {t('password.current')}
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label>
        {t('password.new')}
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
        {t('password.repeat')}
        <input name="repeat" type="password" autoComplete="new-password" required />
      </label>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit" disabled={busy}>
        <Icon name="check" />
        {t('password.change')}
      </button>
    </form>
  );
}
