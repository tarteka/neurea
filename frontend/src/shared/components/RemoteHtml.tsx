import { useMemo } from 'react';
import { useNavigate } from 'react-router';

const HASHTAG = /^#([\p{L}\p{M}\p{N}_]+)$/u;

/** Los enlaces de etiqueta de otro servidor, cambiados por la página de aquí. */
function localTags(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  for (const link of parsed.querySelectorAll('a')) {
    const tag = HASHTAG.exec(link.textContent.trim())?.[1];
    if (!tag) continue;
    link.setAttribute('href', `/etiquetas/${encodeURIComponent(tag.toLowerCase())}`);
    link.removeAttribute('target');
    link.dataset.tag = '';
  }
  return parsed.body.innerHTML;
}

/**
 * HTML de otro servidor. Solo para campos que el backend entrega ya saneados
 * (`contentHtml`, `bioHtml`); nunca para texto escrito aquí.
 */
export function RemoteHtml({ html }: { html: string }) {
  const navigate = useNavigate();
  const shown = useMemo(() => localTags(html), [html]);
  return (
    <div
      className="remote"
      onClick={(event) => {
        const link = (event.target as Element).closest('a[data-tag]');
        // Con Ctrl o Mayúsculas, el navegador abre otra pestaña.
        if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        void navigate(link.getAttribute('href')!);
      }}
      dangerouslySetInnerHTML={{ __html: shown }}
    />
  );
}
