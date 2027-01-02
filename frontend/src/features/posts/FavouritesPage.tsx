import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { t } from '../../shared/i18n';
import { PostList } from './PostList';
import { usePosts } from './usePosts';

export function FavouritesPage() {
  useDocumentTitle(t('nav.favourites'));
  const posts = usePosts('/favourites');
  return (
    <>
      <h1>{t('nav.favourites')}</h1>
      <PostList {...posts} onUnliked={posts.remove} />
    </>
  );
}
