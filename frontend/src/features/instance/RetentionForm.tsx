import { type SubmitEvent, useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { getRetention, setRetention } from './api';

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
      setMessage('Plazo guardado.');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="retention-title">
      <h2 id="retention-title">Limpieza</h2>
      <p className="muted">
        Una vez al día se borran las publicaciones de otros servidores recibidas hace más
        tiempo. Se conservan las de quienes sigues, los mensajes directos, las respuestas
        y menciones, lo que aparece en tus avisos y lo que has marcado, republicado o
        contestado.
      </p>
      <label>
        Días que se guardan (0: no borrar nunca)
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
        Guardar plazo
      </button>
    </form>
  );
}
