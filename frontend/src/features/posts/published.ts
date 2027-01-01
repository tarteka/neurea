import { useEffect, useRef } from 'react';
import type { Post } from './api';

type Listener = (post: Post) => void;
const listeners = new Set<Listener>();

/** La redacción vive fuera de las páginas: así se enteran de lo recién publicado. */
export const announcePublished = (post: Post) => {
  for (const listener of listeners) listener(post);
};

export function usePublished(listener: Listener) {
  const current = useRef(listener);
  useEffect(() => {
    current.current = listener;
  });
  useEffect(() => {
    const call: Listener = (post) => current.current(post);
    listeners.add(call);
    return () => {
      listeners.delete(call);
    };
  }, []);
}
