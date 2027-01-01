export const MAX_FOLLOWED_TAGS = 20;
export const MAX_TAG_SERVERS = 3;
/** Publicaciones que se piden por etiqueta y servidor. */
export const TAG_FEED_SIZE = 10;

export interface FollowedTagRepository {
  tags(): Promise<string[]>;
  add(tag: string): Promise<void>;
  remove(tag: string): Promise<void>;
  /** Servidores a los que preguntar, como `mastodon.social`. */
  servers(): Promise<string[]>;
  setServers(hosts: string[]): Promise<void>;
}

/** Las direcciones ActivityPub que un servidor conoce con una etiqueta. Null si falla. */
export type TagFeed = (host: string, tag: string) => Promise<string[] | null>;
