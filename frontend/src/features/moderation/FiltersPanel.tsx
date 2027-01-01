import { type SubmitEvent, useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { t } from '../../shared/i18n';
import { addFilter, type Filter, getFilters, removeFilter } from './api';

const ACTIONS: Record<Filter['action'], string> = {
  warn: t('filters.warn'),
  hide: t('filters.hide'),
};

/** Palabras y etiquetas que no se quieren ver. */
export function FiltersPanel() {
  const [filters, setFilters] = useState<Filter[] | null>(null);
  const [phrase, setPhrase] = useState('');
  const [action, setAction] = useState<Filter['action']>('warn');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getFilters(controller.signal).then(
      ({ items }) => setFilters(items),
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, []);

  async function change(request: () => Promise<{ items: Filter[] }>) {
    setBusy(true);
    setError('');
    try {
      setFilters((await request()).items);
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (await change(() => addFilter(phrase, action))) setPhrase('');
  }

  return (
    <>
      <form className="card stack" onSubmit={(event) => void submit(event)}>
        <label>
          {t('filters.phrase')}
          <input
            value={phrase}
            maxLength={100}
            placeholder={t('filters.placeholder')}
            onChange={(event) => setPhrase(event.target.value)}
          />
        </label>
        <label>
          {t('filters.action')}
          <select
            value={action}
            onChange={(event) => setAction(event.target.value as Filter['action'])}
          >
            {Object.entries(ACTIONS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">{t('filters.hint')}</p>
        <button type="submit" disabled={busy || !phrase.trim()}>
          {t('filters.add')}
        </button>
      </form>
      {error && <ErrorMessage message={error} />}
      {!filters && !error && <Loading />}
      {filters?.length === 0 && <Empty icon="eyeOff">{t('filters.none')}</Empty>}
      {filters && filters.length > 0 && (
        <ul className="rows" aria-label={t('filters.title')}>
          {filters.map((filter) => (
            <li key={filter.id}>
              <div className="row-name">
                <strong>{filter.phrase}</strong>
                <span className="muted">{ACTIONS[filter.action]}</span>
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label={t('filters.removeOne', { phrase: filter.phrase })}
                onClick={() => void change(() => removeFilter(filter.id))}
              >
                {t('common.remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
