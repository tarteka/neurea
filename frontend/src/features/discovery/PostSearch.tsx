import { type SubmitEvent, useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import { PostList } from '../posts/PostList';
import { usePosts } from '../posts/usePosts';
import { t } from '../../shared/i18n';

export function PostSearch() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setQuery(text.trim());
  }

  return (
    <>
      <form className="card stack" onSubmit={submit} role="search">
        <label>
          {t('search.text')}
          <input
            value={text}
            maxLength={100}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button className="primary" type="submit" disabled={text.trim().length < 2}>
          <Icon name="search" />
          {t('search.findPosts')}
        </button>
      </form>
      <p className="muted">{t('search.scope')}</p>
      {query && <Results key={query} query={query} />}
    </>
  );
}

function Results({ query }: { query: string }) {
  const posts = usePosts(`/search/posts?q=${encodeURIComponent(query)}`);
  return <PostList {...posts} />;
}
