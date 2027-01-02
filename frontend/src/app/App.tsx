import { InstanceProvider } from '../features/instance/InstanceProvider';
import { EmojiProvider } from '../shared/emoji/EmojiProvider';
import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router';
import { AboutPage } from '../features/about/AboutPage';
import { AuthorizePage } from '../features/apps/AuthorizePage';
import { InteractionPage } from '../features/accounts/InteractionPage';
import { AccountPage } from '../features/accounts/AccountPage';
import { FederatedPage } from '../features/federated/FederatedPage';
import { ModerationPage } from '../features/moderation/ModerationPage';
import { ConversationPage } from '../features/discovery/ConversationPage';
import { FollowedTagsPage } from '../features/discovery/FollowedTagsPage';
import { ListPage, ListsPage } from '../features/discovery/ListsPage';
import { ConnectionsPage } from '../features/accounts/ConnectionsPage';
import { SearchPage } from '../features/accounts/SearchPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { BookmarksPage } from '../features/posts/BookmarksPage';
import { FavouritesPage } from '../features/posts/FavouritesPage';
import { PostPage } from '../features/posts/PostPage';
import { MessagesPage } from '../features/posts/MessagesPage';
import { TagPage } from '../features/posts/TagPage';
import { TimelinePage } from '../features/posts/TimelinePage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { useProfile } from '../features/profile/profile-context';
import { SettingsPage } from '../features/profile/SettingsPage';
import { SessionProvider } from '../features/session/SessionProvider';
import { ErrorMessage, Loading } from '../shared/components/Status';
import { Layout } from './Layout';
import { t } from '../shared/i18n';
import { Toaster } from '../shared/components/Toaster';

function NotFound() {
  return (
    <>
      <h1>{t('app.notFound')}</h1>
      <Link to="/">{t('app.backHome')}</Link>
    </>
  );
}

/** El perfil propio está en `/@usuario`; el enrutador no admite la arroba en el patrón. */
function OwnProfile() {
  const { handle } = useParams();
  const { profile, error, reload } = useProfile();
  if (!handle?.startsWith('@')) return <NotFound />;
  if (!profile) {
    return error ? <ErrorMessage message={error} onRetry={reload} /> : <Loading />;
  }
  return handle === `@${profile.username}` ? <ProfilePage /> : <NotFound />;
}

export function App() {
  return (
    <InstanceProvider>
      <EmojiProvider>
        <BrowserRouter>
          <Toaster />
          <SessionProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<TimelinePage />} />
                <Route path="fediverso" element={<FederatedPage />} />
                <Route path="moderacion" element={<ModerationPage />} />
                <Route path=":handle" element={<OwnProfile />} />
                <Route path="publicaciones/:id" element={<PostPage />} />
                <Route path="conversacion/:id" element={<ConversationPage />} />
                <Route path="listas" element={<ListsPage />} />
                <Route path="listas/:id" element={<ListPage />} />
                <Route path="etiquetas" element={<FollowedTagsPage />} />
                <Route path="etiquetas/:tag" element={<TagPage />} />
                <Route path="favoritos" element={<FavouritesPage />} />
                <Route path="marcadores" element={<BookmarksPage />} />
                <Route path="mensajes" element={<MessagesPage />} />
                <Route path="avisos" element={<NotificationsPage />} />
                <Route path="buscar" element={<SearchPage />} />
                <Route path="conexiones" element={<ConnectionsPage />} />
                <Route path="cuentas/:id" element={<AccountPage />} />
                {/* La dirección la fija la costumbre: la usan otros servidores. */}
                <Route path="authorize_interaction" element={<InteractionPage />} />
                <Route path="configuracion" element={<SettingsPage />} />
                <Route path="acerca" element={<AboutPage />} />
                {/* La dirección la fija OAuth: la piden las aplicaciones. */}
                <Route path="oauth/authorize" element={<AuthorizePage />} />
                <Route path="acceso" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </SessionProvider>
        </BrowserRouter>
      </EmojiProvider>
    </InstanceProvider>
  );
}
