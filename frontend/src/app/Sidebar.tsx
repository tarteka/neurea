import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { getLists, type AccountList } from '../features/discovery/api';
import { NotificationsLink } from '../features/notifications/NotificationsLink';
import { useProfile } from '../features/profile/profile-context';
import { Avatar } from '../shared/components/Avatar';
import { Brand } from '../shared/components/Brand';
import { Icon, type IconName } from '../shared/components/Icon';
import { toTop } from '../shared/scroll';
import { t } from '../shared/i18n';

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: '/buscar', label: t('nav.search'), icon: 'search' },
  { to: '/conexiones', label: t('nav.connections'), icon: 'users' },
  { to: '/etiquetas', label: t('nav.tags'), icon: 'hash' },
  { to: '/marcadores', label: t('nav.bookmarks'), icon: 'bookmark' },
  { to: '/moderacion', label: t('nav.moderation'), icon: 'shield' },
  { to: '/configuracion', label: t('nav.settings'), icon: 'settings' },
  { to: '/acerca', label: t('nav.about'), icon: 'info' },
];

const FOLDED = 'lists-folded';

interface SidebarProps {
  onCompose(): void;
  onLogout(): void;
}

/** Menú lateral; en pantallas estrechas se despliega con el botón de menú. */
export function Sidebar({ onCompose, onLogout }: SidebarProps) {
  const { pathname } = useLocation();
  const { profile } = useProfile();
  const [lists, setLists] = useState<AccountList[]>([]);
  // Se guarda la página en la que se abrió: al navegar queda cerrado.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const close = () => setOpenAt(null);
  // Plegado o no, se recuerda en este navegador.
  const [folded, setFolded] = useState(() => localStorage.getItem(FOLDED) === '1');
  function toggleLists() {
    localStorage.setItem(FOLDED, folded ? '0' : '1');
    setFolded(!folded);
  }

  // Al cambiar de página, por si se ha creado o borrado alguna.
  useEffect(() => {
    const controller = new AbortController();
    getLists(controller.signal).then(
      (result) => setLists(result.items),
      () => {},
    );
    return () => controller.abort();
  }, [pathname]);

  const name = profile ? profile.displayName || profile.username : '';

  return (
    <header
      className={open ? 'sidebar open' : 'sidebar'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <div className="sidebar-top">
        <Link
          to="/"
          className="brand"
          onClick={() => {
            close();
            toTop();
          }}
        >
          <Brand />
        </Link>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="menu"
          onClick={() => setOpenAt(open ? null : pathname)}
        >
          <Icon name="menu" /> {t('nav.menu')}
        </button>
      </div>
      <div id="menu" className="sidebar-menu">
        <nav
          aria-label={t('nav.main')}
          onClick={(event) => {
            close();
            if ((event.target as Element).closest('a')) toTop();
          }}
        >
          <div className="quick">
            <NavLink to="/" end aria-label={t('nav.home')} title={t('nav.home')}>
              <Icon name="home" />
            </NavLink>
            <NavLink
              to="/fediverso"
              aria-label={t('nav.federated')}
              title={t('nav.federated')}
            >
              <Icon name="globe" />
            </NavLink>
            <NavLink
              to="/mensajes"
              aria-label={t('nav.messages')}
              title={t('nav.messages')}
            >
              <Icon name="mail" />
            </NavLink>
            <NotificationsLink />
            {profile && (
              <NavLink
                to={`/@${profile.username}`}
                aria-label={t('nav.profile')}
                title={t('nav.profileOf', { username: profile.username })}
              >
                <Avatar url={profile.avatarUrl} name={name} />
              </NavLink>
            )}
          </div>
          <button
            type="button"
            className="compose"
            onClick={() => {
              close();
              onCompose();
            }}
          >
            <Icon name="edit" /> {t('nav.newPost')}
          </button>
          {LINKS.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={to === '/etiquetas'}>
              <Icon name={icon} /> {label}
            </NavLink>
          ))}
          <button
            type="button"
            className="section"
            aria-expanded={!folded}
            aria-controls="sidebar-lists"
            onClick={(event) => {
              // Plegar no cierra el menú en pantallas estrechas.
              event.stopPropagation();
              toggleLists();
            }}
          >
            {t('nav.lists')} <Icon name="down" />
          </button>
          <div id="sidebar-lists" className="sidebar-lists" hidden={folded}>
            {lists.map((list) => (
              <NavLink key={list.id} to={`/listas/${list.id}`}>
                <Icon name="list" /> {list.title}
              </NavLink>
            ))}
            <NavLink to="/listas" end>
              <Icon name="plus" /> {t('nav.createList')}
            </NavLink>
          </div>
        </nav>
        <button type="button" className="logout" onClick={onLogout}>
          <Icon name="logout" /> {t('nav.logout')}
        </button>
      </div>
    </header>
  );
}
