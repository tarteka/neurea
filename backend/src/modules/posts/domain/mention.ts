/** Mención resuelta en una publicación propia. */
export interface Mention {
  /** usuario@dominio, como se escribió (sin la arroba inicial). */
  handle: string;
  actorUri: string;
  url: string;
}

export interface MentionResolver {
  resolve(content: string): Promise<Mention[]>;
}

export const MAX_MENTIONS = 10;

export const MENTION_PATTERN =
  /(?<![\w/.@])@([a-z0-9_]+(?:[.-][a-z0-9_]+)*)@([a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?)/gi;

export function extractHandles(content: string): string[] {
  const handles = [...content.matchAll(MENTION_PATTERN)].map(
    ([, user, host]) => `${user}@${host}`,
  );
  return [...new Set(handles)].slice(0, MAX_MENTIONS);
}
