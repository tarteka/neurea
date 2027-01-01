import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Post } from './api';

// Mismas reglas que el servidor para lo que sale federado.
const TOKEN =
  /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}]|(?<![\w@/.])@[A-Za-z0-9_]{1,64}@[A-Za-z0-9.-]+[A-Za-z0-9](?::\d{1,5})?|(?<![\p{L}\p{N}_/#&])#[\p{N}_]*\p{L}[\p{L}\p{N}_]*)/iu;

/** Texto propio con enlaces. React escapa todo lo demás. */
export function PostText({ post }: { post: Post }) {
  const link = (token: string): ReactNode => {
    if (token.startsWith('#')) {
      const tag = token.slice(1).toLowerCase();
      return <Link to={`/etiquetas/${encodeURIComponent(tag)}`}>{token}</Link>;
    }
    const external = (href: string) => (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {token}
      </a>
    );
    if (!token.startsWith('@')) return external(token);
    const mention = post.mentions.find(
      (m) => `@${m.handle}`.toLowerCase() === token.toLowerCase(),
    );
    return mention ? external(mention.url) : token;
  };

  // Con un grupo de captura, `split` deja los enlaces en las posiciones impares.
  return (
    <p className="text">
      {post.content.split(TOKEN).map((part, i) => (
        <Fragment key={i}>{i % 2 ? link(part) : part}</Fragment>
      ))}
    </p>
  );
}
