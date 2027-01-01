import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listConnections } from './api';
import { t } from '../../shared/i18n';

/** Cuántas cuentas sigues y cuántas te siguen, con enlace a cada lista. */
export function ConnectionCounts() {
  const [counts, setCounts] = useState<{ following: number; followers: number } | null>(
    null,
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      listConnections('following', controller.signal),
      listConnections('followers', controller.signal),
    ]).then(
      ([following, followers]) =>
        setCounts({
          // Las solicitudes sin aceptar todavía no cuentan.
          following: following.items.filter((a) => a.following === 'accepted').length,
          followers: followers.items.length,
        }),
      // Sin cifras el perfil sigue sirviendo.
      () => {},
    );
    return () => controller.abort();
  }, []);

  if (!counts) return null;
  return (
    <p className="counts">
      <Link to="/conexiones">
        <strong>{counts.following}</strong> {t('connections.following')}
      </Link>
      <Link to="/conexiones?tab=seguidores">
        <strong>{counts.followers}</strong>{' '}
        {t('connections.followerCount', { count: counts.followers })}
      </Link>
    </p>
  );
}
