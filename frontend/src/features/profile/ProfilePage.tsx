import { Link } from 'react-router';
import { ConnectionCounts } from '../accounts/ConnectionCounts';
import { ZoomAvatar } from '../posts/ZoomAvatar';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { Emojified } from '../../shared/emoji/Emojified';
import { Icon } from '../../shared/components/Icon';
import { PostCard } from '../posts/PostCard';
import { PostList } from '../posts/PostList';
import { usePins } from '../posts/usePins';
import { usePosts } from '../posts/usePosts';
import { useSession } from '../session/session-context';
import { ProfileFields } from './ProfileFields';
import { useProfile } from './profile-context';
import { t } from '../../shared/i18n';

export function ProfilePage() {
  useDocumentTitle(t('nav.profile'));
  const { profile, error, reload } = useProfile();
  const { status } = useSession();
  const posts = usePosts();
  const pins = usePins(status === 'authenticated');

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
          <ZoomAvatar url={profile.avatarUrl} name={name} />
          {status === 'authenticated' && (
            <Link className="button" to="/configuracion">
              <Icon name="edit" />
              {t('profile.edit')}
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
      {pins.items.length > 0 && (
        <>
          <h2>{t('profile.pinned')}</h2>
          {pins.items.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onDeleted={(id) => {
                posts.remove(id);
                pins.reload();
              }}
              onPinChange={pins.reload}
            />
          ))}
        </>
      )}
      <h2>{t('search.posts')}</h2>
      <PostList
        {...posts}
        remove={(id) => {
          posts.remove(id);
          pins.reload();
        }}
        onPinChange={pins.reload}
      />
    </>
  );
}
