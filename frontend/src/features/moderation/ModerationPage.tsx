import { BotTag } from '../../shared/components/BotTag';
import { Emojified } from '../../shared/emoji/Emojified';
import { type SubmitEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { Avatar } from '../../shared/components/Avatar';
import { Icon } from '../../shared/components/Icon';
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
import { FiltersPanel } from './FiltersPanel';
import { MeasuresForm } from './MeasuresForm';
import { t } from '../../shared/i18n';

const APPLIED: [keyof Measures, string][] = [
  ['blocked', t('moderation.blocked')],
  ['silenced', t('moderation.silenced')],
  ['sensitive', t('measure.sensitive')],
  ['rejectMedia', t('measure.rejectMedia')],
];

/** La web de la instancia, en otra pestaña. */
function VisitSite({ domain }: { domain: string }) {
  const label = t('moderation.visit', { domain });
  return (
    <a
      className="button visit"
      href={`https://${domain}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
    >
      <Icon name="external" />
    </a>
  );
}

/** Quién, qué se le aplica y, al pedirlo, las casillas para cambiarlo. */
function ModeratedRow(props: {
  item: Moderated;
  onSave(measures: Measures, reason: string): Promise<void>;
}) {
  const { item } = props;
  const [open, setOpen] = useState(false);
  // De una cuenta bloqueada sin datos no hay nada que cambiar.
  const editable = item.kind === 'domain' || item.accountId !== null;
  const name = item.displayName || item.label;
  return (
    <li>
      {item.kind === 'account' && (
        <Avatar
          url={item.avatarUrl ?? null}
          name={item.displayName || item.label.slice(1)}
        />
      )}
      <div className="row-name">
        {item.accountId ? (
          <Link to={`/cuentas/${item.accountId}`}>
            <strong>
              <Emojified text={name} emojis={item.emojis ?? []} />
            </strong>
          </Link>
        ) : (
          <strong>
            <Emojified text={name} emojis={item.emojis ?? []} />
          </strong>
        )}
        {name !== item.label && <span className="muted">{item.label}</span>}
        {item.reason && (
          <span className="muted">
            {t('moderation.reasonShown', { reason: item.reason })}
          </span>
        )}
        {!editable && <span className="muted">{t('moderation.noData')}</span>}
      </div>
      <BotTag bot={item.bot} />
      {APPLIED.filter(([key]) => item[key]).map(([key, label]) => (
        <span key={key} className={`state-tag ${key}`}>
          {label}
        </span>
      ))}
      {item.kind === 'domain' && <VisitSite domain={item.label} />}
      {editable && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('account.moderate')}
        </button>
      )}
      {open && (
        <div className="row-detail">
          <MeasuresForm
            initial={item}
            {...(item.kind === 'domain' && { reason: item.reason })}
            onSave={props.onSave}
          />
        </div>
      )}
    </li>
  );
}

export function ModerationPage() {
  useDocumentTitle(t('nav.moderation'));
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
    reason = '',
  ) {
    if (item.kind === 'domain') {
      await setDomainMeasures(item.label, m);
      // Sin medidas no hay motivo que guardar: el servidor ya lo borra.
      if (Object.values(m).some(Boolean)) await setDomainReason(item.label, reason);
    } else if (item.accountId) await setAccountMeasures(item.accountId, m);
    reload();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setAdding(typed.trim().toLowerCase());
  }

  const moderated = new Set(overview?.items.map((item) => item.label));
  const domains = overview?.items.filter((item) => item.kind === 'domain') ?? [];
  const accounts = overview?.items.filter((item) => item.kind === 'account') ?? [];

  const rows = (items: Moderated[], label: string, className = 'rows') =>
    items.length > 0 && (
      <ul className={className} aria-label={label}>
        {items.map((item) => (
          <ModeratedRow
            key={`${item.kind} ${item.label}`}
            item={item}
            onSave={(measures, reason) => save(item, measures, reason)}
          />
        ))}
      </ul>
    );

  return (
    <>
      <h1>{t('nav.moderation')}</h1>
      <Tabs
        label={t('nav.moderation')}
        tabs={[
          {
            id: 'medidas',
            label: t('moderation.instances'),
            icon: 'shield',
            count: domains.length,
            content: (
              <>
                <form className="card stack" onSubmit={submit}>
                  <label>
                    {t('moderation.addInstance')}
                    <input
                      value={typed}
                      maxLength={253}
                      placeholder={t('moderation.domainPlaceholder')}
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(event) => setTyped(event.target.value)}
                    />
                  </label>
                  <button type="submit" disabled={!typed.trim()}>
                    {t('moderation.choose')}
                  </button>
                </form>
                {adding && !moderated.has(adding) && (
                  <section className="card stack" key={adding}>
                    <h2>{adding}</h2>
                    <MeasuresForm
                      initial={NO_MEASURES}
                      reason=""
                      onSave={async (measures, reason) => {
                        await save(
                          { kind: 'domain', label: adding, accountId: null },
                          measures,
                          reason,
                        );
                        setAdding('');
                        setTyped('');
                      }}
                    />
                  </section>
                )}
                {error && <ErrorMessage message={error} />}
                {!overview && !error && <Loading />}

                {overview && !domains.length && (
                  <Empty icon="shield">{t('moderation.noInstances')}</Empty>
                )}
                {rows(domains, t('moderation.instancesList'))}
              </>
            ),
          },
          {
            id: 'cuentas',
            label: t('search.accounts'),
            icon: 'user',
            count: accounts.length,
            content: (
              <>
                {overview && !accounts.length && (
                  <Empty icon="user">{t('moderation.noAccounts')}</Empty>
                )}
                {rows(accounts, t('moderation.accountsList'), 'rows plain')}
              </>
            ),
          },
          {
            id: 'filtros',
            label: t('filters.title'),
            icon: 'eyeOff',
            content: <FiltersPanel />,
          },
          {
            id: 'instancias',
            label: t('moderation.known'),
            icon: 'server',
            count: overview?.instances.length ?? 0,
            content: (
              <>
                {overview?.instances.length === 0 && (
                  <Empty icon="server">{t('moderation.noKnown')}</Empty>
                )}
                {overview && overview.instances.length > 0 && (
                  <ul className="rows" aria-label={t('moderation.knownList')}>
                    {overview.instances.map(({ domain, accounts }) => (
                      <li key={domain}>
                        <div className="row-name">
                          <strong>{domain}</strong>
                          <span className="muted">
                            {t('moderation.accountCount', { count: accounts })}
                          </span>
                        </div>
                        <VisitSite domain={domain} />
                        {!moderated.has(domain) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdding(domain);
                              setParams({});
                              window.scrollTo({ top: 0 });
                            }}
                          >
                            {t('account.moderate')}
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
