/** Un servidor que reenvía publicaciones públicas entre las instancias suscritas. */
export interface Relay {
  id: string;
  inboxUri: string;
  followUri: string;
  state: 'pending' | 'accepted' | 'rejected';
  /** Se conoce cuando contesta. */
  actorUri: string | null;
  createdAt: Date;
}

export interface RelayRepository {
  list(): Promise<Relay[]>;
  /** Null si esa bandeja ya estaba. */
  add(relay: { inboxUri: string; followUri: string }): Promise<Relay | null>;
  remove(id: string): Promise<void>;
  findByFollowUri(followUri: string): Promise<Relay | null>;
  answer(id: string, state: 'accepted' | 'rejected', actorUri: string): Promise<void>;
}

export interface RelayPublisher {
  createFollowUri(): Promise<string>;
  subscribe(relay: Relay): Promise<void>;
  unsubscribe(relay: Relay): Promise<void>;
}
