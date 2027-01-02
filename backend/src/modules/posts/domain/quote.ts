/** Quién puede citar nuestras publicaciones públicas y no listadas. */
export const QUOTE_POLICIES = ['anyone', 'followers', 'nobody'] as const;
export type QuotePolicy = (typeof QUOTE_POLICIES)[number];

/** El permiso dado a una publicación ajena para citar una nuestra. */
export interface QuoteAuthorization {
  id: string;
  /** La publicación propia citada. */
  postId: string;
  /** Quién cita. */
  actorUri: string;
  quotingUri: string;
  revokedAt: Date | null;
}

export interface QuoteAuthorizationRepository {
  find(id: string): Promise<QuoteAuthorization | null>;
  findFor(postId: string, quotingUri: string): Promise<QuoteAuthorization | null>;
  /** Si ya había uno para esa cita, devuelve el que había. */
  create(data: {
    postId: string;
    actorUri: string;
    quotingUri: string;
  }): Promise<QuoteAuthorization>;
  /** Queda anotado como retirado, para no volver a darlo. */
  revoke(id: string): Promise<void>;
}

/** Lo que cita una publicación propia. */
export interface PostQuote {
  /** Publicación citada. */
  uri: string;
  url: string;
  /** Su autor; null si es nuestra, que no hay que pedirse permiso. */
  actorUri: string | null;
  state: 'pending' | 'accepted' | 'rejected';
  /** El permiso que nos han dado. */
  authorizationUri: string | null;
}
