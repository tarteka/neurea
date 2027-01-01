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

  if (state === null || state === 'unsupported') return null;
  return (
    <div className="push-toggle">
      <span className="muted">
        {state === 'denied' ? t('push.denied') : t(`push.${state}`)}
      </span>
      {state !== 'denied' && (
        <button type="button" disabled={busy} onClick={() => void toggle()}>
          {state === 'on' ? t('push.disable') : t('push.enable')}
        </button>
      )}
      {error && <ErrorMessage message={error} />}
    </div>
  );
}
