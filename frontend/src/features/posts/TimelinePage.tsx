import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostList } from './PostList';
import { usePublished } from './published';
import { usePosts } from './usePosts';

export function TimelinePage() {
  useDocumentTitle('Inicio');
  const posts = usePosts('/timeline');
  usePublished((post) => {
    // Los mensajes directos no forman parte del inicio.
    if (post.visibility !== 'direct') posts.add(post);
  });
  return (
    <>
      <h1>Inicio</h1>
      <PostList {...posts} />
    </>
  );
}
