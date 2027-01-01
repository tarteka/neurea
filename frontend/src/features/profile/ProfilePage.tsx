import { Link } from 'react-router';
import { ConnectionCounts } from '../accounts/ConnectionCounts';
import { Avatar } from '../../shared/components/Avatar';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { Emojified } from '../../shared/emoji/Emojified';
import { Icon } from '../../shared/components/Icon';
import { PostList } from '../posts/PostList';
import { usePosts } from '../posts/usePosts';
import { useSession } from '../session/session-context';
import { ProfileFields } from './ProfileFields';
import { useProfile } from './profile-context';

export function ProfilePage() {
  useDocumentTitle('Perfil');
  const { profile, error, reload } = useProfile();
  const { status } = useSession();
  const posts = usePosts();

  if (!profile) {
    return error ? <ErrorMessage message={error} onRetry={reload} /> : <Loading />;
  }
  const name = profile.displayName || profile.username;

  return (
    <>
      {profile.headerUrl && (
        <img className="header-image" src={profile.headerUrl} alt="" />
      )}
      <header className="card profile">
        <div className="profile-top">
          <Avatar url={profile.avatarUrl} name={name} size="large" />
          {status === 'authenticated' && (
            <Link className="button" to="/configuracion">
              <Icon name="edit" />
              Editar perfil
            </Link>
          )}
        </div>
        <div>
          <h1>
            <Emojified text={name} />
          </h1>
          <p className="muted">@{profile.username}</p>
          {profile.bio && (
            <p className="text">
              <Emojified text={profile.bio} />
            </p>
          )}
          <ProfileFields fields={profile.fields} />
          {status === 'authenticated' && <ConnectionCounts />}
        </div>
      </header>
      <h2>Publicaciones</h2>
      <PostList {...posts} />
    </>
  );
}
