import { useCallback, useEffect, useState } from 'react';
import { request } from '../../shared/api/client';
import type { Post } from './api';

/** Las publicaciones fijadas en el perfil. Si fallan, el perfil se ve sin ellas. */
export function usePins(enabled: boolean) {
  const [items, setItems] = useState<Post[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    request<{ items: Post[] }>('/pins', { signal: controller.signal }).then(
      (found) => setItems(found.items),
      () => {},
    );
    return () => controller.abort();
  }, [enabled, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { items, reload };
}
