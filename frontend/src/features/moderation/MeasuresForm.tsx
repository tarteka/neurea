import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { ErrorMessage } from '../../shared/components/Status';
import type { Measures } from './api';

const OPTIONS: [keyof Measures, string][] = [
  ['silenced', 'Silenciar: dejar de verlo, sin que lo sepa'],
  ['sensitive', 'Forzar contenido sensible: sus adjuntos salen ocultos'],
  ['rejectMedia', 'Rechazar multimedia: ni adjuntos ni imágenes de perfil'],
  ['blocked', 'Bloquear: no entra ni sale nada'],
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
  }
  const plain = () =>
    void save().catch((cause: unknown) => setError(errorMessage(cause)));

  return (
    <div className="stack">
      {OPTIONS.map(([key, label]) => (
        <label key={key} className="choice">
          <input
            type="checkbox"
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
          Motivo (opcional)
          <input
            value={text}
            maxLength={500}
            onChange={(event) => setText(event.target.value)}
          />
          <span className="muted">
            Se ve en «Acerca de» si publicas los servidores moderados, en{' '}
            <Link to="/configuracion?tab=instancia&seccion=acerca">Configuración</Link>.
          </span>
        </label>
      )}
      {changed &&
        (measures.blocked && !saved.blocked ? (
          // Bloquear rompe los seguimientos y no se recuperan al desbloquear.
          <ConfirmButton
            label="Bloquear"
            question="Se perderán los seguimientos en ambos sentidos. ¿Bloquear?"
            onConfirm={save}
          />
        ) : (
          <button type="button" className="primary" onClick={plain}>
            Guardar medidas
          </button>
        ))}
      {error && <ErrorMessage message={error} />}
    </div>
  );
}
