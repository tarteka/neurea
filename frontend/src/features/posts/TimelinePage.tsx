import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostList } from './PostList';
import { usePublished } from './published';
import { usePosts } from './usePosts';
import { t } from '../../shared/i18n';

export function TimelinePage() {
  useDocumentTitle(t('nav.home'));
  const posts = usePosts('/timeline');
  usePublished((post) => {
    // Los mensajes directos no forman parte del inicio.
    if (post.visibility !== 'direct') posts.add(post);
  });
  return (
    <>
      <h1>{t('nav.home')}</h1>
      <PostList {...posts} />
    </>
  );
}
