import { type SubmitEvent, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { type AboutSettings, getAboutSettings, saveAboutSettings } from './api';
import { t } from '../../shared/i18n';

export function AboutForm() {
  const [settings, setSettings] = useState<AboutSettings | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getAboutSettings(controller.signal).then(setSettings, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, []);

  if (!settings) return error ? <ErrorMessage message={error} /> : null;
  const change = (changes: Partial<AboutSettings>) => {
    setMessage('');
    setSettings({ ...settings, ...changes });
  };
  const { rules } = settings;
  const move = (from: number, to: number) => {
    const next = [...rules];
    next.splice(to, 0, ...next.splice(from, 1));
    change({ rules: next });
  };

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await saveAboutSettings(settings!);
      setMessage(t('common.saved'));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="about-form-title">
      <h2 id="about-form-title">{t('about.formTitle')}</h2>
      <p className="muted">
        {t('about.formHint')} <Link to="/acerca">{t('about.seeIt')}</Link>
      </p>
      <section className="group stack" aria-labelledby="about-intro">
        <h3 id="about-intro">{t('about.introGroup')}</h3>
        <label>
          {t('about.textField')}
          <textarea
            rows={6}
            value={settings.about}
            maxLength={10000}
            onChange={(event) => change({ about: event.target.value })}
          />
        </label>
        <label>
          {t('about.email')}
          <input
            type="email"
            value={settings.contactEmail}
            maxLength={254}
            onChange={(event) => change({ contactEmail: event.target.value })}
          />
        </label>
      </section>
      <section className="group stack" aria-labelledby="about-rules">
        <h3 id="about-rules">{t('about.rules')}</h3>
        {rules.map((rule, i) => (
          <div key={i} className="rule-row">
            {/* El campo ya se anuncia como «Regla N». */}
            <span className="rule-number" aria-hidden="true">
              {i + 1}.
            </span>
            <textarea
              className="rule"
              rows={2}
              aria-label={t('about.rule', { n: i + 1 })}
              value={rule}
              maxLength={500}
              onChange={(event) =>
                change({
                  rules: rules.map((r, at) => (at === i ? event.target.value : r)),
                })
              }
            />
            <div className="actions">
              <button
                type="button"
                aria-label={t('about.ruleUp', { n: i + 1 })}
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={t('about.ruleDown', { n: i + 1 })}
                disabled={i === rules.length - 1}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={t('about.ruleRemove', { n: i + 1 })}
                onClick={() => change({ rules: rules.filter((_, at) => at !== i) })}
              >
                {t('common.remove')}
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          disabled={rules.length >= 30}
          onClick={() => change({ rules: [...rules, ''] })}
        >
          {t('about.addRule')}
        </button>
      </section>
      <section className="group stack" aria-labelledby="about-servers">
        <h3 id="about-servers">{t('about.serversGroup')}</h3>
        <label className="choice">
          <input
            type="checkbox"
            checked={settings.showModeration}
            onChange={(event) => change({ showModeration: event.target.checked })}
          />
          {t('about.showModeration')}
        </label>
      </section>
      {error && <ErrorMessage message={error} />}
      <p role="status">{message}</p>
      <button className="primary" type="submit" disabled={busy}>
        {t('about.save')}
      </button>
    </form>
  );
}
