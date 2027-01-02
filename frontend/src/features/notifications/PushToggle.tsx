import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { t } from '../../shared/i18n';
import { disablePush, enablePush, pushState, type PushState } from './push';

export function PushToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    pushState().then(setState, () => setState('unsupported'));
  }, []);

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      setState(await (state === 'on' ? disablePush() : enablePush()));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const available = state === 'on' || state === 'off';
  return (
    <section className="card stack" aria-labelledby="push-title">
      <h2 id="push-title">{t('notifications.title')}</h2>
      <label className="switch-row">
        <span>{t('push.title')}</span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          aria-describedby="push-state"
          checked={state === 'on'}
          disabled={busy || !available}
          onChange={() => void toggle()}
        />
      </label>
      <p id="push-state" className="muted">
        {state && t(`push.${state}`)}
      </p>
      {error && <ErrorMessage message={error} />}
    </section>
  );
}
