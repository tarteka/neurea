import { type SubmitEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import {
  getOverview,
  type Measures,
  type Moderated,
  NO_MEASURES,
  type Overview,
  setAccountMeasures,
  setDomainMeasures,
  setDomainReason,
} from './api';
import { MeasuresForm } from './MeasuresForm';

const APPLIED: [keyof Measures, string][] = [
  ['blocked', 'Bloqueada'],
  ['silenced', 'Silenciada'],
  ['sensitive', 'Contenido sensible'],
  ['rejectMedia', 'Sin multimedia'],
];

/** Quién, qué se le aplica y, al pedirlo, las casillas para cambiarlo. */
function ModeratedRow(props: {
  item: Moderated;
  onSave(measures: Measures): Promise<void>;
}) {
  const { item } = props;
  const [open, setOpen] = useState(false);
  // De una cuenta bloqueada sin datos no hay nada que cambiar.
  const editable = item.kind === 'domain' || item.accountId !== null;
  return (
    <li>
      <div className="row-name">
        {item.accountId ? (
          <Link to={`/cuentas/${item.accountId}`}>
            <strong>{item.label}</strong>
          </Link>
        ) : (
          <strong>{item.label}</strong>
        )}
        {!editable && <span className="muted">Ya no quedan datos de la cuenta.</span>}
      </div>
      {APPLIED.filter(([key]) => item[key]).map(([key, label]) => (
        <span key={key} className={`state-tag ${key}`}>
          {label}
        </span>
      ))}
      {editable && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          Moderar
        </button>
      )}
      {open && (
        <div className="row-detail">
          <MeasuresForm initial={item} onSave={props.onSave} />
          {item.kind === 'domain' && (
            <ReasonForm domain={item.label} initial={item.reason} />
          )}
        </div>
      )}
    </li>
  );
}

function ReasonForm({ domain, initial }: { domain: string; initial: string }) {
  const [reason, setReason] = useState(initial);
  const [message, setMessage] = useState('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    try {
      await setDomainReason(domain, reason);
      setMessage('Motivo guardado.');
    } catch (cause) {
      setMessage(errorMessage(cause));
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Motivo público (opcional)
        <input
          value={reason}
          maxLength={500}
          onChange={(event) => {
            setReason(event.target.value);
            setMessage('');
          }}
        />
      </label>
      <button type="submit">Guardar motivo</button>
      <p role="status">{message}</p>
    </form>
  );
}

export function ModerationPage() {
  useDocumentTitle('Moderación');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState('');
  const [, setParams] = useSearchParams();

  useEffect(() => {
    const controller = new AbortController();
    getOverview(controller.signal).then(setOverview, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, [version]);

  const reload = () => setVersion((value) => value + 1);

  async function save(
    item: Pick<Moderated, 'kind' | 'label' | 'accountId'>,
    m: Measures,
  ) {
    if (item.kind === 'domain') await setDomainMeasures(item.label, m);
    else if (item.accountId) await setAccountMeasures(item.accountId, m);
    reload();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setAdding(typed.trim().toLowerCase());
  }

  const moderated = new Set(overview?.items.map((item) => item.label));

  return (
    <>
      <h1>Moderación</h1>
      <Tabs
        label="Moderación"
        tabs={[
          {
            id: 'medidas',
            label: 'Con medidas',
            icon: 'shield',
            count: overview?.items.length ?? 0,
            content: (
              <>
                <form className="card stack" onSubmit={submit}>
                  <label>
                    Añadir una instancia (incluye sus subdominios)
                    <input
                      value={typed}
                      maxLength={253}
                      placeholder="ejemplo.social"
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(event) => setTyped(event.target.value)}
                    />
                  </label>
                  <button type="submit" disabled={!typed.trim()}>
                    Elegir medidas
                  </button>
                </form>
                {adding && !moderated.has(adding) && (
                  <section className="card stack" key={adding}>
                    <h2>{adding}</h2>
                    <MeasuresForm
                      initial={NO_MEASURES}
                      onSave={async (measures) => {
                        await save(
                          { kind: 'domain', label: adding, accountId: null },
                          measures,
                        );
                        setAdding('');
                        setTyped('');
                      }}
                    />
                  </section>
                )}
                {error && <ErrorMessage message={error} />}
                {!overview && !error && <Loading />}

                {overview?.items.length === 0 && (
                  <Empty icon="shield">
                    No hay ninguna cuenta ni instancia moderada.
                  </Empty>
                )}
                {overview && overview.items.length > 0 && (
                  <ul className="rows" aria-label="Con medidas">
                    {overview.items.map((item) => (
                      <ModeratedRow
                        key={`${item.kind} ${item.label}`}
                        item={item}
                        onSave={(measures) => save(item, measures)}
                      />
                    ))}
                  </ul>
                )}
              </>
            ),
          },
          {
            id: 'instancias',
            label: 'Instancias conocidas',
            icon: 'server',
            count: overview?.instances.length ?? 0,
            content: (
              <>
                {overview?.instances.length === 0 && (
                  <Empty icon="server">Todavía no conoce ninguna.</Empty>
                )}
                {overview && overview.instances.length > 0 && (
                  <ul className="rows" aria-label="Instancias conocidas">
                    {overview.instances.map(({ domain, accounts }) => (
                      <li key={domain}>
                        <div className="row-name">
                          <strong>{domain}</strong>
                          <span className="muted">
                            {accounts} {accounts === 1 ? 'cuenta' : 'cuentas'}
                          </span>
                        </div>
                        {!moderated.has(domain) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdding(domain);
                              setParams({});
                              window.scrollTo({ top: 0 });
                            }}
                          >
                            Moderar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ),
          },
        ]}
      />
    </>
  );
}
