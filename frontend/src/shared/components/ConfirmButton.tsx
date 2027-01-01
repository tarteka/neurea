import { useState } from 'react';
import { errorMessage } from '../api/client';
import { ErrorMessage } from './Status';
import { t } from '../i18n';

interface ConfirmButtonProps {
  label: string;
  question: string;
  onConfirm(): Promise<void>;
}

export function ConfirmButton({ label, question, onConfirm }: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <>
      <div className="actions">
        <span>{question}</span>
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => void confirm()}
        >
          {t('common.yes', { action: label.toLowerCase() })}
        </button>
        <button type="button" onClick={() => setAsking(false)}>
          {t('common.cancel')}
        </button>
      </div>
      {error && <ErrorMessage message={error} />}
    </>
  );
}
