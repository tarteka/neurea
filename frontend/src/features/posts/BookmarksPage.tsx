import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { t } from '../../shared/i18n';
import { PostList } from './PostList';
import { usePosts } from './usePosts';

export function BookmarksPage() {
  useDocumentTitle(t('nav.bookmarks'));
  const posts = usePosts('/bookmarks');
  return (
    <>
      <h1>{t('nav.bookmarks')}</h1>
      <PostList {...posts} onUnbookmarked={posts.remove} />
    </>
  );
}
