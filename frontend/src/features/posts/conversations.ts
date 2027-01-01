import { type Entry, isRemote, type RemoteAuthor } from './api';

export interface Conversation {
  /** Las direcciones de las otras personas. */
  key: string;
  people: { handle: string; account: RemoteAuthor | null }[];
  /** De la más antigua a la más reciente. */
  messages: Entry[];
  last: Entry;
}

/** Con quién es un mensaje: quien lo escribe o, si es propio, los mencionados. */
const others = (entry: Entry) =>
  isRemote(entry) ? [entry.author.handle] : entry.mentions.map((m) => m.handle);

/**
 * Junta los mensajes por las personas con las que son. `entries` viene de más
 * reciente a más antiguo, y así salen también las conversaciones.
 */
export function conversations(entries: Entry[]): Conversation[] {
  const authors = new Map(
    entries.filter(isRemote).map((post) => [post.author.handle, post.author]),
  );
  const found = new Map<string, Conversation>();
  for (const entry of entries) {
    const handles = [...new Set(others(entry))].sort();
    const key = handles.join(' ');
    const known = found.get(key);
    if (known) known.messages.unshift(entry);
    else {
      found.set(key, {
        key,
        people: handles.map((handle) => ({
          handle,
          account: authors.get(handle) ?? null,
        })),
        messages: [entry],
        last: entry,
      });
    }
  }
  return [...found.values()];
}
