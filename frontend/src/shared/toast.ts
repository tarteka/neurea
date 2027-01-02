/** Avisos breves de que algo ha salido bien. Los errores se quedan junto a lo que falla. */
export interface Toast {
  id: number;
  text: string;
  link?: { to: string; label: string };
}

const SHOWN_MS = 5000;

let toasts: readonly Toast[] = [];
let last = 0;
const listeners = new Set<() => void>();

function set(next: readonly Toast[]) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

export const dismissToast = (id: number) => set(toasts.filter((one) => one.id !== id));

export function showToast(text: string, link?: Toast['link']) {
  const id = ++last;
  // Como mucho tres a la vez: el más antiguo deja sitio.
  set([...toasts.slice(-2), { id, text, ...(link && { link }) }]);
  setTimeout(dismissToast, SHOWN_MS, id);
}

export const currentToasts = () => toasts;

export function onToasts(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
