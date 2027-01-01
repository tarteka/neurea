import { useState } from 'react';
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
  onSave(measures: Measures): Promise<void>;
}

export function MeasuresForm({ initial, onSave }: MeasuresFormProps) {
  const [measures, setMeasures] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState('');
  const changed = OPTIONS.some(([key]) => measures[key] !== saved[key]);

  async function save() {
    setError('');
    await onSave(measures);
    setSaved(measures);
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
