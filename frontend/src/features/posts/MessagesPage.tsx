import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostComposer } from './PostComposer';
import { PostList } from './PostList';
import { usePublished } from './published';
import { usePosts } from './usePosts';

export function MessagesPage() {
  useDocumentTitle('Mensajes');
  const posts = usePosts('/messages');
  usePublished((post) => {
    if (post.visibility === 'direct') posts.add(post);
  });
  return (
    <>
      <h1>Mensajes</h1>
      <PostComposer onPublished={posts.add} defaultVisibility="direct" />
      <PostList {...posts} />
    </>
  );
}
