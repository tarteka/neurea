import { type SubmitEvent, useEffect, useState } from 'react';
import { renderSVG } from 'uqr';
import { errorMessage } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { disableTwoFactor, enableTwoFactor, getTwoFactor, setupTwoFactor } from './api';
import { t } from '../../shared/i18n';

type Step =
  | { name: 'loading' }
  | { name: 'off' }
  | { name: 'confirm'; secret: string; username: string }
  | { name: 'codes'; codes: string[] }
  | { name: 'on'; left: number };

/** El QR se dibuja aquí: el secreto no sale hacia ningún servicio. */
function qrCode(secret: string, username: string): string {
  const label = encodeURIComponent(`${window.location.host}:${username}`);
  const issuer = encodeURIComponent(window.location.host);
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}`;
  return `data:image/svg+xml,${encodeURIComponent(renderSVG(uri))}`;
}

export function TwoFactorForm() {
  const [step, setStep] = useState<Step>({ name: 'loading' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getTwoFactor(controller.signal).then(
      (state) =>
        setStep(
          state.enabled ? { name: 'on', left: state.recoveryCodesLeft } : { name: 'off' },
        ),
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get('password'));
    const code = String(data.get('code'));
    setError('');
    setBusy(true);
    try {
      if (step.name === 'off') {
        setStep({ name: 'confirm', ...(await setupTwoFactor(password)) });
      } else if (step.name === 'confirm') {
        const { recoveryCodes } = await enableTwoFactor(code);
        setStep({ name: 'codes', codes: recoveryCodes });
      } else if (step.name === 'on') {
        await disableTwoFactor(password, code);
        setStep({ name: 'off' });
      }
      form.reset();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const passwordField = (
    <label>
      {t('login.password')}
      <input name="password" type="password" autoComplete="current-password" required />
    </label>
  );

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="two-factor-title">
      <h2 id="two-factor-title">{t('twoFactor.title')}</h2>

      {step.name === 'loading' && !error && <Loading />}

      {step.name === 'off' && (
        <>
          <p className="muted">{t('twoFactor.intro')}</p>
          {passwordField}
        </>
      )}

      {step.name === 'confirm' && (
        <>
          <p>{t('twoFactor.scan')}</p>
          <img
            className="qr"
            src={qrCode(step.secret, step.username)}
            alt={t('twoFactor.qr')}
            width="200"
            height="200"
          />
          <p className="muted">
            {t('twoFactor.manual')} <code>{step.secret}</code>
          </p>
          <label>
            {t('twoFactor.code')}
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
          </label>
        </>
      )}

      {step.name === 'codes' && (
        <>
          <p role="status">{t('twoFactor.enabled')}</p>
          <p>
            <strong>{t('twoFactor.keep')}</strong> {t('twoFactor.keepHint')}
          </p>
          <ul>
            {step.codes.map((code) => (
              <li key={code}>
                <code>{code}</code>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="primary"
            onClick={() => setStep({ name: 'on', left: step.codes.length })}
          >
            {t('twoFactor.saved')}
          </button>
        </>
      )}

      {step.name === 'on' && (
        <>
          <p>{t('twoFactor.left', { count: step.left })}</p>
          {passwordField}
          <label>
            {t('login.code')}
            <input name="code" autoComplete="one-time-code" required />
          </label>
        </>
      )}

      {error && <ErrorMessage message={error} />}
      {(step.name === 'off' || step.name === 'confirm' || step.name === 'on') && (
        <button className="primary" type="submit" disabled={busy}>
          <Icon name="shield" />
          {step.name === 'off' && t('twoFactor.activate')}
          {step.name === 'confirm' && t('twoFactor.confirm')}
          {step.name === 'on' && t('twoFactor.deactivate')}
        </button>
      )}
    </form>
  );
}
