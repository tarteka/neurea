import type { MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';

/** Lo que dentro de una publicación ya hace algo al pulsarlo. */
const OWN_ACTION =
  'a, button, input, textarea, select, label, summary, form, dialog, figure, audio, video';

/**
 * Pulsar en cualquier otro sitio de una publicación abre su conversación. Con
 * teclado se llega por los enlaces de la propia tarjeta.
 */
export function useOpenPost(postId: string) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const url = `/conversacion/${postId}`;

  return (event: MouseEvent) => {
    if ((event.target as Element).closest(OWN_ACTION)) return;
    // Quien está seleccionando texto no quiere irse.
    if (window.getSelection()?.toString()) return;
    // De una conversación a otra no se apila: «Volver» lleva a la lista.
    const replace = pathname.startsWith('/conversacion/');
    if (pathname !== url) void navigate(url, { replace });
  };
}
