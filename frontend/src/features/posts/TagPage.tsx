import { useParams } from 'react-router';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { FollowTagButton } from '../discovery/FollowTagButton';
import { PostList } from './PostList';
import { usePosts } from './usePosts';
import { t } from '../../shared/i18n';

export function TagPage() {
  const { tag = '' } = useParams();
  // La clave reinicia la lista al cambiar de etiqueta.
  return <Tagged key={tag} tag={tag} />;
}

function Tagged({ tag }: { tag: string }) {
  useDocumentTitle(`#${tag}`);
  const posts = usePosts(`/tags/${encodeURIComponent(tag)}`);
  return (
    <>
      <h1>#{tag}</h1>
      <p className="muted">{t('tags.localHint')}</p>
      <FollowTagButton tag={tag} />
      <PostList {...posts} />
    </>
  );
}
