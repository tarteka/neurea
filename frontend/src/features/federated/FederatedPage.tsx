import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostList } from '../posts/PostList';
import { usePublished } from '../posts/published';
import { usePosts } from '../posts/usePosts';
import { getRelays } from './api';

export function FederatedPage() {
  useDocumentTitle('Fediverso');
  const posts = usePosts('/timeline/federated');
  const [hasRelays, setHasRelays] = useState<boolean | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getRelays(controller.signal).then(
      (result) => setHasRelays(result.items.length > 0),
      // Sin saberlo, mejor no decir nada.
      () => {},
    );
    return () => controller.abort();
  }, []);
  usePublished((post) => {
    if (post.visibility === 'public') posts.add(post);
  });
  return (
    <>
      <h1>Fediverso</h1>
      {/* Con algún relay ya puesto, el consejo sobra. */}
      {hasRelays === false && (
        <p className="muted">
          Todo lo público que conoce tu instancia. Para recibir más, añade un{' '}
          <Link to="/configuracion?tab=federacion">relay</Link>.
        </p>
      )}
      <PostList {...posts} />
    </>
  );
}
