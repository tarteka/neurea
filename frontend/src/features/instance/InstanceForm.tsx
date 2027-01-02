import { type ChangeEvent, type SubmitEvent, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { DEFAULT_LOGO, type Instance, useInstance } from '../../shared/instance';
import { removeLogo, updateInstance, uploadLogo } from './api';
import { t } from '../../shared/i18n';

const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export function InstanceForm() {
  const instance = useInstance();
  // Sin editar se muestra lo guardado, aunque llegue después.
  const [draft, setDraft] = useState<{
    name?: string;
    description?: string;
    maxPostLength?: string;
  }>({});
  const maxPostLength = draft.maxPostLength ?? String(instance.maxPostLength);
  const name = draft.name ?? instance.name;
  const description = draft.description ?? instance.description;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function run(action: () => Promise<Instance>, done: string) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      instance.update(await action());
      setMessage(done);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void run(
      () => updateInstance({ name, description, maxPostLength: Number(maxPostLength) }),
      t('instance.saved'),
    );
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    // Permite volver a elegir el mismo archivo.
    input.value = '';
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) setError(t('instance.tooBig'));
    else void run(() => uploadLogo(file), t('instance.logoChanged'));
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="instance-title">
      <h2 id="instance-title">{t('instance.title')}</h2>
      <section className="group stack" aria-labelledby="instance-logo">
        <h3 id="instance-logo">{t('instance.logoGroup')}</h3>
        <img
          src={instance.logoUrl ?? DEFAULT_LOGO}
          alt={t('instance.currentLogo')}
          width="72"
          height="72"
        />
        <label>
          {t('instance.newLogo')}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={choose}
            disabled={busy}
          />
        </label>
        {instance.logoUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(removeLogo, t('instance.originalUsed'))}
          >
            {t('instance.restoreLogo')}
          </button>
        )}
      </section>
      <section className="group stack" aria-labelledby="instance-identity">
        <h3 id="instance-identity">{t('instance.identityGroup')}</h3>
        <label>
          {t('instance.name')}
          <input
            value={name}
            maxLength={60}
            required
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label>
          {t('instance.description')}
          <textarea
            rows={3}
            value={description}
            maxLength={500}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </label>
      </section>
      <section className="group stack" aria-labelledby="instance-posts">
        <h3 id="instance-posts">{t('instance.postsGroup')}</h3>
        <label>
          {t('instance.maxLength')}
          <input
            type="number"
            min={100}
            max={10000}
            required
            value={maxPostLength}
            onChange={(event) =>
              setDraft({ ...draft, maxPostLength: event.target.value })
            }
          />
        </label>
      </section>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit" disabled={busy}>
        {t('instance.save')}
      </button>
    </form>
  );
}
