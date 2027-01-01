import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { toTop } from '../../shared/scroll';
import { isRemote } from './api';
import { PostCard } from './PostCard';
import { RemotePostCard } from './RemotePostCard';
import type { usePosts } from './usePosts';

export function PostList(posts: ReturnType<typeof usePosts>) {
  const { items, loading, error, hasMore, loadMore, retry, remove } = posts;
  const { freshCount, showFresh } = posts;
  return (
    <>
      {freshCount > 0 && (
        <button
          type="button"
          className="primary fresh"
          onClick={() => {
            showFresh();
            toTop();
          }}
        >
          {freshCount === 1
            ? 'Ver 1 publicación nueva'
            : `Ver ${freshCount} publicaciones nuevas`}
        </button>
      )}
      {items.map((post) =>
        isRemote(post) ? (
          <RemotePostCard key={post.id} post={post} />
        ) : (
          <PostCard key={post.id} post={post} onDeleted={remove} />
        ),
      )}
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={retry} />}
      {!loading && !error && items.length === 0 && !hasMore && (
        <Empty icon="edit">Todavía no hay publicaciones.</Empty>
      )}
      {!loading && !error && hasMore && (
        <button type="button" onClick={() => void loadMore()}>
          Cargar más
        </button>
      )}
    </>
  );
}
