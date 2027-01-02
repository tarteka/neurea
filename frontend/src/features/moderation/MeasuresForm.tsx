import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { ErrorMessage } from '../../shared/components/Status';
import type { Measures } from './api';
import { t } from '../../shared/i18n';
import { showToast } from '../../shared/toast';

const OPTIONS: [keyof Measures, string][] = [
  ['silenced', t('moderation.silenceOption')],
  ['sensitive', t('moderation.sensitiveOption')],
  ['rejectMedia', t('moderation.rejectMediaOption')],
  ['blocked', t('moderation.blockOption')],
];

interface MeasuresFormProps {
  initial: Measures;
  /** Solo en los servidores: el motivo que puede publicarse en «Acerca de». */
  reason?: string;
  onSave(measures: Measures, reason: string): Promise<void>;
}

/** Solo las cuatro medidas: el servidor rechaza cualquier otro dato. */
const only = ({ blocked, silenced, sensitive, rejectMedia }: Measures): Measures => ({
  blocked,
  silenced,
  sensitive,
  rejectMedia,
});

export function MeasuresForm({ initial, reason, onSave }: MeasuresFormProps) {
  const [measures, setMeasures] = useState(() => only(initial));
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(reason ?? '');
  const [savedText, setSavedText] = useState(reason ?? '');
  const [error, setError] = useState('');
  const changed =
    text !== savedText || OPTIONS.some(([key]) => measures[key] !== saved[key]);

  async function save() {
    setError('');
    await onSave(measures, text);
    setSaved(measures);
    setSavedText(text);
    showToast(t('common.saved'));
  }
  const plain = () =>
    void save().catch((cause: unknown) => setError(errorMessage(cause)));

  return (
    <div className="stack">
      {OPTIONS.map(([key, label]) => (
        <label key={key} className="choice">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={measures[key]}
            onChange={(event) =>
              setMeasures({ ...measures, [key]: event.target.checked })
            }
          />
          {label}
        </label>
      ))}
      {reason !== undefined && (
        <label>
          {t('moderation.reason')}
          <input
            value={text}
            maxLength={500}
            onChange={(event) => setText(event.target.value)}
          />
          <span className="muted">
            {t('moderation.reasonHint')}{' '}
            <Link to="/configuracion?tab=instancia&seccion=acerca">
              {t('nav.settings')}
            </Link>
            .
          </span>
        </label>
      )}
      {changed &&
        (measures.blocked && !saved.blocked ? (
          // Bloquear rompe los seguimientos y no se recuperan al desbloquear.
          <ConfirmButton
            label={t('moderation.block')}
            question={t('moderation.blockQuestion')}
            onConfirm={save}
          />
        ) : (
          <button type="button" className="primary" onClick={plain}>
            {t('moderation.saveMeasures')}
          </button>
        ))}
      {error && <ErrorMessage message={error} />}
    </div>
  );
}
