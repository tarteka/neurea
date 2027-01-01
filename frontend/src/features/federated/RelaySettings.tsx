import { type SubmitEvent, useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { ErrorMessage } from '../../shared/components/Status';
import { addRelay, getRelays, type Relay, removeRelay } from './api';

const STATES = {
  pending: 'Esperando respuesta',
  accepted: 'Conectado',
  rejected: 'Rechazado',
} as const;

/** La respuesta del relay llega después: se consulta mientras haya alguno pendiente. */
const POLL_MS = 5000;

export function RelaySettings() {
  const [relays, setRelays] = useState<Relay[]>([]);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const pending = relays.some((relay) => relay.state === 'pending');

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      getRelays(controller.signal).then(
        (result) => setRelays(result.items),
        (cause: unknown) => {
          if (!controller.signal.aborted) setError(errorMessage(cause));
        },
      );
    void load();
    const timer = pending ? setInterval(() => void load(), POLL_MS) : undefined;
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [pending, version]);

  async function change(action: () => Promise<unknown>) {
    setError('');
    try {
      await action();
      setVersion((value) => value + 1);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void change(async () => {
      await addRelay(url);
      setUrl('');
    });
  }

  return (
    <section className="card stack" id="relays">
      <h2>Relays</h2>
      <p className="muted">
        Un relay reenvía publicaciones de muchas instancias a la cronología «Fediverso».
        Al conectarte, <strong>tus publicaciones públicas se envían también a él</strong>.
        Uno activo puede traer mucho tráfico y ocupar disco.
      </p>
      {relays.map((relay) => (
        <div key={relay.id} className="relay">
          <span>{relay.inboxUrl}</span>
          <span className="muted">{STATES[relay.state]}</span>
          <ConfirmButton
            label="Quitar"
            question="¿Dejar de recibir de este relay?"
            onConfirm={() => change(() => removeRelay(relay.id))}
          />
        </div>
      ))}
      <form className="stack" onSubmit={submit}>
        <label>
          Dirección de la bandeja del relay
          <input
            type="url"
            value={url}
            maxLength={500}
            placeholder="https://relay.ejemplo.org/inbox"
            onChange={(event) => setUrl(event.target.value)}
          />
        </label>
        <button className="primary" type="submit" disabled={!url.trim()}>
          Conectar
        </button>
      </form>
      {error && <ErrorMessage message={error} />}
    </section>
  );
}
