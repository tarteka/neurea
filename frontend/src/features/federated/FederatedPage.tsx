import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostList } from '../posts/PostList';
import { usePublished } from '../posts/published';
import { usePosts } from '../posts/usePosts';
import { getRelays } from './api';
import { t } from '../../shared/i18n';

export function FederatedPage() {
  useDocumentTitle(t('nav.federated'));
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
      <h1>{t('nav.federated')}</h1>
      {/* Con algún relay ya puesto, el consejo sobra. */}
      {hasRelays === false && (
        <p className="muted">
          {t('federated.hint')} <Link to="/configuracion?tab=federacion">relay</Link>.
        </p>
      )}
      <PostList {...posts} />
    </>
  );
}
