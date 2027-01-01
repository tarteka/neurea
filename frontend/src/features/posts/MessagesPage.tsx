import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { ConversationList } from './ConversationList';
import { PostComposer } from './PostComposer';
import { PostList } from './PostList';
import { usePublished } from './published';
import { usePosts } from './usePosts';
import { t } from '../../shared/i18n';

export function MessagesPage() {
  useDocumentTitle(t('nav.messages'));
  const posts = usePosts('/messages');
  usePublished((post) => {
    if (post.visibility === 'direct') posts.add(post);
  });
  return (
    <>
      <h1>{t('nav.messages')}</h1>
      <PostComposer onPublished={posts.add} defaultVisibility="direct" />
      <PostList
        {...posts}
        list={<ConversationList items={posts.items} onDeleted={posts.remove} />}
      />
    </>
  );
}
