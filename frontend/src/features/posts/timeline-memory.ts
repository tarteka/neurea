import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import type { Entry } from './api';

export interface Snapshot {
  items: Entry[];
  nextCursor: string | null;
}

/** Más allá de estas visitas no se recuerda por dónde se iba. */
const LIMIT = 20;
const memory = new Map<string, Snapshot & { scrollY: number }>();

/** Al salir no queda nada de lo leído. */
export const forgetTimelines = () => memory.clear();

/**
 * Recuerda lo cargado y la posición de cada visita a una lista, para dejarla como
 * estaba al volver atrás.
 */
export function useTimelineMemory(path: string) {
  const { key } = useLocation();
  const id = `${key} ${path}`;
  const back = useNavigationType() === 'POP';
  const [restored] = useState(() => (back ? memory.get(id) : undefined));
  const snapshot = useRef<Snapshot>(restored ?? { items: [], nextCursor: null });
  const scrollY = useRef(0);

  useLayoutEffect(() => {
    if (restored) window.scrollTo(0, restored.scrollY);
    scrollY.current = window.scrollY;
    const track = () => {
      scrollY.current = window.scrollY;
    };
    window.addEventListener('scroll', track, { passive: true });
    return () => {
      window.removeEventListener('scroll', track);
      // Lo último que se guardó, no lo que había al montar.
      const last = snapshot.current;
      if (!last.items.length) return;
      memory.delete(id);
      memory.set(id, { ...last, scrollY: scrollY.current });
      if (memory.size > LIMIT) memory.delete(memory.keys().next().value!);
    };
  }, [id, restored]);

  const save = useCallback((current: Snapshot) => {
    snapshot.current = current;
  }, []);

  return { restored, save };
}

/** Pone al día lo recordado con la primera página, sin añadir ni mover nada. */
export function refreshed(current: Entry[], page: Entry[]): Entry[] {
  const known = new Set(current.map((entry) => entry.id));
  const last = current.findIndex((entry) => entry.id === page.at(-1)?.id);
  if (last < 0) return current;
  return [...page.filter((entry) => known.has(entry.id)), ...current.slice(last + 1)];
}
