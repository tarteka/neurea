import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { refreshed, useTimelineMemory } from './timeline-memory';
import { listPosts, type Entry, type Post, type PostPage } from './api';

export const REFRESH_MS = 30_000;

/** Lista paginada. `path` no cambia durante la vida del componente. */
export function usePosts(path = '/posts') {
  const { restored, save } = useTimelineMemory(path);
  const [items, setItems] = useState<Entry[]>(restored?.items ?? []);
  const [fresh, setFresh] = useState<Entry[]>([]);
  const [nextCursor, setNextCursor] = useState(restored?.nextCursor ?? null);
  const [loading, setLoading] = useState(!restored);
  const [error, setError] = useState('');
  const busy = useRef(false);

  const append = useCallback((page: PostPage) => {
    setItems((current) => {
      const known = new Set(current.map((post) => post.id));
      return [...current, ...page.items.filter((post) => !known.has(post.id))];
    });
    setNextCursor(page.nextCursor);
    setError('');
    setLoading(false);
  }, []);

  const fail = useCallback((cause: unknown) => {
    setError(errorMessage(cause));
    setLoading(false);
  }, []);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (restored && attempt === 0) {
      // Ya está en pantalla: solo se ponen al día los cambios.
      listPosts(path, null, controller.signal).then(
        (page) => setItems((current) => refreshed(current, page.items)),
        () => {},
      );
    } else {
      listPosts(path, null, controller.signal).then(append, (cause: unknown) => {
        if (!controller.signal.aborted) fail(cause);
      });
    }
    return () => controller.abort();
  }, [path, append, fail, attempt, restored]);

  useEffect(() => {
    save({ items, nextCursor });
  }, [save, items, nextCursor]);

  // Lo nuevo no se cuela solo: se ofrece, para no mover lo que se está leyendo.
  useEffect(() => {
    if (loading) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      listPosts(path, null, controller.signal).then(
        (page) => {
          const known = new Set(items.map((post) => post.id));
          const first = page.items.findIndex((post) => known.has(post.id));
          setFresh(first < 0 ? page.items : page.items.slice(0, first));
        },
        // Un fallo al refrescar no estorba: ya se intentará de nuevo.
        () => {},
      );
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [path, items, loading]);

  async function loadMore() {
    if (!nextCursor || busy.current) return;
    busy.current = true;
    setLoading(true);
    await listPosts(path, nextCursor).then(append, fail);
    busy.current = false;
  }

  const without = (id: string) => (current: Entry[]) =>
    current.filter((post) => post.id !== id);

  return {
    items,
    loading,
    error,
    hasMore: nextCursor !== null,
    loadMore,
    freshCount: fresh.length,
    showFresh() {
      const added = new Set(fresh.map((post) => post.id));
      setItems((current) => [...fresh, ...current.filter((p) => !added.has(p.id))]);
      setFresh([]);
    },
    retry() {
      setLoading(true);
      setError('');
      if (nextCursor) void loadMore();
      else setAttempt((value) => value + 1);
    },
    add: (post: Post) =>
      setItems((current) => [post, ...current.filter((p) => p.id !== post.id)]),
    remove: (id: string) => {
      setItems(without(id));
      setFresh(without(id));
    },
  };
}
