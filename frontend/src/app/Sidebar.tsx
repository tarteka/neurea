import { useEffect, useState } from 'react';
import { SourceLink } from '../shared/components/SourceLink';
import { Link, NavLink, useLocation } from 'react-router';
import { getLists, type AccountList } from '../features/discovery/api';
import { NotificationsLink } from '../features/notifications/NotificationsLink';
import { useProfile } from '../features/profile/profile-context';
import { Avatar } from '../shared/components/Avatar';
import { Brand } from '../shared/components/Brand';
import { Icon, type IconName } from '../shared/components/Icon';

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: '/fediverso', label: 'Fediverso', icon: 'globe' },
  { to: '/conexiones', label: 'Conexiones', icon: 'users' },
  { to: '/etiquetas', label: 'Etiquetas', icon: 'hash' },
  { to: '/moderacion', label: 'Moderación', icon: 'shield' },
  { to: '/configuracion', label: 'Configuración', icon: 'settings' },
];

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
        <Link to="/" className="brand" onClick={close}>
          <Brand />
        </Link>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="menu"
          onClick={() => setOpenAt(open ? null : pathname)}
        >
          <Icon name="menu" /> Menú
        </button>
      </div>
      <div id="menu" className="sidebar-menu">
        <nav aria-label="Principal" onClick={close}>
          <div className="quick">
            <NavLink to="/" end aria-label="Inicio" title="Inicio">
              <Icon name="home" />
            </NavLink>
            <NavLink to="/buscar" aria-label="Buscar" title="Buscar">
              <Icon name="search" />
            </NavLink>
            <NavLink to="/mensajes" aria-label="Mensajes" title="Mensajes">
              <Icon name="mail" />
            </NavLink>
            <NotificationsLink />
            <NavLink
              to="/perfil"
              aria-label="Perfil"
              title={profile ? `Perfil de @${profile.username}` : 'Perfil'}
            >
              {profile ? (
                <Avatar url={profile.avatarUrl} name={name} />
              ) : (
                <Icon name="user" />
              )}
            </NavLink>
          </div>
          <button
            type="button"
            className="compose"
            onClick={() => {
              close();
              onCompose();
            }}
          >
            <Icon name="edit" /> Nueva publicación
          </button>
          {LINKS.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={to === '/etiquetas'}>
              <Icon name={icon} /> {label}
            </NavLink>
          ))}
          <p className="section">Listas</p>
          {lists.map((list) => (
            <NavLink key={list.id} to={`/listas/${list.id}`}>
              <Icon name="list" /> {list.title}
            </NavLink>
          ))}
          <NavLink to="/listas" end>
            <Icon name="plus" /> Crear lista
          </NavLink>
        </nav>
        <button type="button" className="logout" onClick={onLogout}>
          <Icon name="logout" /> Salir
        </button>
        <SourceLink />
      </div>
    </header>
  );
}
