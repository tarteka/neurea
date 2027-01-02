import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { t } from '../../shared/i18n';
import { getHideBots, setHideBots } from './api';
import { showToast } from '../../shared/toast';

export function BotsForm() {
  const [hide, setHide] = useState<boolean | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getHideBots(controller.signal).then(
      (result) => setHide(result.hide),
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, []);

  async function change(next: boolean) {
    setError('');
    try {
      await setHideBots(next);
      setHide(next);
      showToast(t('bots.saved'));
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <section className="card stack" aria-labelledby="bots-title">
      <h2 id="bots-title">{t('bots.title')}</h2>
      <p className="muted">{t('bots.intro')}</p>
      <label className="choice">
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={hide ?? false}
          disabled={hide === null}
          onChange={(event) => void change(event.target.checked)}
        />
        {t('bots.hide')}
      </label>
      {error && <ErrorMessage message={error} />}
    </section>
  );
}
