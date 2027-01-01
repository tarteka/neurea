import { Link } from 'react-router';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostList } from '../posts/PostList';
import { usePublished } from '../posts/published';
import { usePosts } from '../posts/usePosts';

export function FederatedPage() {
  useDocumentTitle('Fediverso');
  const posts = usePosts('/timeline/federated');
  usePublished((post) => {
    if (post.visibility === 'public') posts.add(post);
  });
  return (
    <>
      <h1>Fediverso</h1>
      <p className="muted">
        Todo lo público que conoce tu instancia. Para recibir más, añade un{' '}
        <Link to="/configuracion?tab=federacion">relay</Link>.
      </p>
      <PostList {...posts} />
    </>
  );
}
