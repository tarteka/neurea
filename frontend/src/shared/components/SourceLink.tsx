import { useInstance } from '../instance';

/** La AGPL pide ofrecer el código a quien usa la instancia por la red. */
export function SourceLink() {
  const { sourceUrl } = useInstance();
  if (!sourceUrl) return null;
  return (
    <p className="source muted">
      <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
        Código fuente
      </a>{' '}
      · AGPL-3.0
    </p>
  );
}
