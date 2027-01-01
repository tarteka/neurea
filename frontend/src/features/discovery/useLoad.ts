import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';

/** Carga al entrar. `load` debe ser estable. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(setData, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, [load]);

  return { data, setData, error, setError };
}
