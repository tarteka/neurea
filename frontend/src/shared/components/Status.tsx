import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function Loading() {
  return (
    <p className="muted" role="status">
      Cargando…
    </p>
  );
}

export function ErrorMessage({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

/** Una lista sin nada todavía. */
export function Empty({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <p className="empty">
      <Icon name={icon} />
      {children}
    </p>
  );
}
