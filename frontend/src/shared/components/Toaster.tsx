import { useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n';
import { currentToasts, dismissToast, onToasts } from '../toast';
import { Icon } from './Icon';

export function Toaster() {
  const toasts = useSyncExternalStore(onToasts, currentToasts);
  // Siempre presente: un lector de pantalla solo anuncia lo que cambia dentro.
  return (
    <div className="toasts" role="status">
      {toasts.map(({ id, text, link }) => (
        <div key={id} className="toast">
          <Icon name="check" />
          <span>
            {text} {link && <Link to={link.to}>{link.label}</Link>}
          </span>
          <button
            type="button"
            className="action"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={() => dismissToast(id)}
          >
            <Icon name="close" />
          </button>
        </div>
      ))}
    </div>
  );
}
