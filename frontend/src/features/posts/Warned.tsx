import type { ReactNode } from 'react';

/** Con aviso de contenido, la publicación queda plegada bajo él. */
export function Warned(props: { warning: string | null; children: ReactNode }) {
  if (!props.warning) return props.children;
  return (
    <details>
      <summary>{props.warning}</summary>
      {props.children}
    </details>
  );
}
