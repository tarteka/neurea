import { type SubmitEvent, useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import { PostList } from '../posts/PostList';
import { usePosts } from '../posts/usePosts';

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
          Texto que buscas
          <input
            value={text}
            maxLength={100}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button className="primary" type="submit" disabled={text.trim().length < 2}>
          <Icon name="search" />
          Buscar publicaciones
        </button>
      </form>
      <p className="muted">Busca en las tuyas y en las que han llegado a tu instancia.</p>
      {query && <Results key={query} query={query} />}
    </>
  );
}

function Results({ query }: { query: string }) {
  const posts = usePosts(`/search/posts?q=${encodeURIComponent(query)}`);
  return <PostList {...posts} />;
}
