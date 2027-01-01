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
} from './api';
import { MeasuresForm } from './MeasuresForm';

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
                {overview?.items.map((item) => (
                  <section key={`${item.kind} ${item.label}`} className="card stack">
                    {item.accountId ? (
                      <Link to={`/cuentas/${item.accountId}`}>
                        <strong>{item.label}</strong>
                      </Link>
                    ) : (
                      <strong>{item.label}</strong>
                    )}
                    {item.kind === 'account' && !item.accountId ? (
                      <p className="muted">Bloqueada; ya no quedan datos de la cuenta.</p>
                    ) : (
                      <MeasuresForm initial={item} onSave={(m) => save(item, m)} />
                    )}
                  </section>
                ))}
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
                {overview?.instances.map(({ domain, accounts }) => (
                  <div key={domain} className="card relay">
                    <span>{domain}</span>
                    <span className="muted">
                      {accounts} {accounts === 1 ? 'cuenta' : 'cuentas'}
                    </span>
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
                  </div>
                ))}
              </>
            ),
          },
        ]}
      />
    </>
  );
}
