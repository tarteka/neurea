/** Cuenta remota que sigue, o ha pedido seguir, a la cuenta local. */
export interface Follower {
  actorUri: string;
  inboxUri: string;
  sharedInboxUri: string | null;
  /** IRI de su actividad Follow, para responderla. */
  followUri: string | null;
  state: FollowerState;
}

export type FollowerState = 'pending' | 'accepted';

export interface FollowerRepository {
  /** Idempotente: repetir la misma cuenta actualiza sus buzones y su estado. */
  save(follower: Follower): Promise<void>;
  find(actorUri: string): Promise<Follower | null>;
  remove(actorUri: string): Promise<void>;
  /** Solo las aceptadas, salvo que se pidan las pendientes. */
  list(state?: FollowerState): Promise<Follower[]>;
  /** Aceptadas. */
  count(): Promise<number>;
}

/** Respuestas a quien pide seguirnos. */
export interface FollowerPublisher {
  accept(follower: Follower): Promise<void>;
  reject(follower: Follower): Promise<void>;
}
