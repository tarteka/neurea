import type { MouseEvent } from 'react';
import { useNavigate } from 'react-router';

/**
 * Texto propio. El HTML lo genera nuestro servidor escapando lo escrito; nunca
 * se construye aquí ni viene de fuera.
 */
export function PostText({ html }: { html: string }) {
  const navigate = useNavigate();

  function follow(event: MouseEvent) {
    const link = (event.target as Element).closest('a');
    const href = link?.getAttribute('href');
    if (!link || !href) return;
    // Lo interno no recarga la aplicación; lo de fuera se abre aparte.
    if (href.startsWith('/')) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      void navigate(href);
    } else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }

  return (
    <div className="rich" onClick={follow} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
