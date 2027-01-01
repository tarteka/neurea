import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { getAccountMeasures, type Measures, setAccountMeasures } from './api';
import { MeasuresForm } from './MeasuresForm';

interface AccountModerationProps {
  accountId: string;
  onSaved(measures: Measures): void;
}

export function AccountModeration({ accountId, onSaved }: AccountModerationProps) {
  const [measures, setMeasures] = useState<Measures | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getAccountMeasures(accountId, controller.signal).then(
      setMeasures,
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, [accountId]);

  return (
    <section className="moderation-panel" aria-label="Moderar esta cuenta">
      {measures && (
        <MeasuresForm
          initial={measures}
          onSave={async (next) => {
            await setAccountMeasures(accountId, next);
            onSaved(next);
          }}
        />
      )}
      {error && <ErrorMessage message={error} />}
    </section>
  );
}
