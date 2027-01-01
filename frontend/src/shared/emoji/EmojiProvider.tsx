import { type ReactNode, useEffect, useState } from 'react';
import { getEmojis } from './api';
import { type CustomEmoji, EmojiContext } from './context';

export function EmojiProvider({ children }: { children: ReactNode }) {
  const [emojis, setEmojis] = useState<CustomEmoji[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    // Sin ellos, cada emoticono se ve como su nombre.
    getEmojis(controller.signal).then(
      (result) => setEmojis(result.items ?? []),
      () => {},
    );
    return () => controller.abort();
  }, []);

  return <EmojiContext value={{ emojis, update: setEmojis }}>{children}</EmojiContext>;
}
