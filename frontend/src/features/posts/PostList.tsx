import type { ReactNode } from 'react';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { toTop } from '../../shared/scroll';
import { isRemote } from './api';
import { PostCard } from './PostCard';
import { RemotePostCard } from './RemotePostCard';
import type { usePosts } from './usePosts';
import { t } from '../../shared/i18n';

interface Grouped {
  /** Para pintarlas de otra forma que una tras otra. */
  list?: ReactNode;
  onPinChange?: () => void;
  /** Desmarcar saca la publicación de esta lista. */
  onUnliked?: (id: string) => void;
  onUnbookmarked?: (id: string) => void;
}

export function PostList(posts: ReturnType<typeof usePosts> & Grouped) {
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
          {t('post.showNew', { count: freshCount })}
        </button>
      )}
      {posts.list ??
        items.map((post) =>
          isRemote(post) ? (
            <RemotePostCard
              key={post.id}
              post={post}
              onUnliked={posts.onUnliked}
              onUnbookmarked={posts.onUnbookmarked}
            />
          ) : (
            <PostCard
              key={post.id}
              post={post}
              onDeleted={remove}
              onPinChange={posts.onPinChange}
              onUnbookmarked={posts.onUnbookmarked}
            />
          ),
        )}
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={retry} />}
      {!loading && !error && items.length === 0 && !hasMore && (
        <Empty icon="edit">{t('post.none')}</Empty>
      )}
      {!loading && !error && hasMore && (
        <button type="button" onClick={() => void loadMore()}>
          {t('common.loadMore')}
        </button>
      )}
    </>
  );
}
