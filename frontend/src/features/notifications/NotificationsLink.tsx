import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { Icon } from '../../shared/components/Icon';
import { unreadCount } from './api';
import { t } from '../../shared/i18n';

/** El contador se consulta al cambiar de página y cada minuto. */
export function NotificationsLink() {
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      unreadCount(controller.signal).then(
        (result) => setCount(result.count),
        () => {},
      );
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [pathname]);

  const unread = pathname === '/avisos' ? 0 : count;
  const label = unread
    ? t('notifications.titleCount', { total: unread })
    : t('notifications.title');

  return (
    <NavLink to="/avisos" aria-label={label} title={label}>
      <Icon name="bell" />
      {unread > 0 && (
        <span className="badge" aria-hidden="true">
          {unread}
        </span>
      )}
    </NavLink>
  );
}
