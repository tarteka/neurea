import { type SubmitEvent, useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { getRetention, setRetention } from './api';
import { t } from '../../shared/i18n';

const MAX_DAYS = 3650;

export function RetentionForm() {
  const [days, setDays] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getRetention(controller.signal).then(
      (result) => setDays(String(result.days)),
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, []);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      await setRetention(Number(days));
      setMessage(t('retention.saved'));
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="retention-title">
      <h2 id="retention-title">{t('retention.title')}</h2>
      <p className="muted">{t('retention.intro')}</p>
      <label>
        {t('retention.days')}
        <input
          type="number"
          min={0}
          max={MAX_DAYS}
          required
          value={days}
          onChange={(event) => setDays(event.target.value)}
        />
      </label>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit" disabled={days === ''}>
        {t('retention.save')}
      </button>
    </form>
  );
}
