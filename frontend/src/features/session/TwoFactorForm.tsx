import { type SubmitEvent, useEffect, useState } from 'react';
import { renderSVG } from 'uqr';
import { errorMessage } from '../../shared/api/client';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { disableTwoFactor, enableTwoFactor, getTwoFactor, setupTwoFactor } from './api';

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
      Contraseña
      <input name="password" type="password" autoComplete="current-password" required />
    </label>
  );

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="two-factor-title">
      <h2 id="two-factor-title">Verificación en dos pasos</h2>

      {step.name === 'loading' && !error && <Loading />}

      {step.name === 'off' && (
        <>
          <p className="muted">
            Además de la contraseña, al entrar se pedirá un código de una app de
            autenticación (Aegis, Google Authenticator, 1Password…).
          </p>
          {passwordField}
        </>
      )}

      {step.name === 'confirm' && (
        <>
          <p>Escanea el código con tu app y escribe las seis cifras que te muestre.</p>
          <img
            className="qr"
            src={qrCode(step.secret, step.username)}
            alt="Código QR para la app de autenticación"
            width="200"
            height="200"
          />
          <p className="muted">
            Si no puedes escanearlo, introduce esta clave: <code>{step.secret}</code>
          </p>
          <label>
            Código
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
          <p role="status">Verificación activada. Las demás sesiones se han cerrado.</p>
          <p>
            <strong>Guarda estos códigos de recuperación.</strong> Cada uno sirve una vez
            si pierdes el móvil, y no se volverán a mostrar.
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
            Ya los he guardado
          </button>
        </>
      )}

      {step.name === 'on' && (
        <>
          <p>
            Activada. Quedan {step.left} códigos de recuperación. Para renovarlos,
            desactívala y vuelve a activarla.
          </p>
          {passwordField}
          <label>
            Código de la app o de recuperación
            <input name="code" autoComplete="one-time-code" required />
          </label>
        </>
      )}

      {error && <ErrorMessage message={error} />}
      {(step.name === 'off' || step.name === 'confirm' || step.name === 'on') && (
        <button className="primary" type="submit" disabled={busy}>
          <Icon name="shield" />
          {step.name === 'off' && 'Activar'}
          {step.name === 'confirm' && 'Confirmar'}
          {step.name === 'on' && 'Desactivar'}
        </button>
      )}
    </form>
  );
}
