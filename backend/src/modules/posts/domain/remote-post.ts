import type { PageCursor } from '../../../shared/domain/cursor.ts';
import type { Mention } from './mention.ts';
import type { RemotePoll } from './poll.ts';
import type { Visibility } from './visibility.ts';

export interface RemoteAttachment {
  url: string;
  mediaType: string;
  description: string;
}

export interface RemoteQuote {
  /** Publicación que cita. */
  quoteUri: string | null;
  quoteAuthorizationUri: string | null;
  /** Solo entonces se enseña. */
  quoteApproved: boolean;
}

export interface RemotePost extends RemoteQuote {
  visibility: Visibility;
  attachments: RemoteAttachment[];
  replyToPostId: string | null;
  /** A qué responde, sea de quien sea. */
  inReplyToUri: string | null;
  /** En minúsculas y sin almohadilla. */
  tags: string[];
  /** A quién menciona, para contestar a todos. */
  mentions: Mention[];
  id: string;
  accountId: string;
  uri: string;
  /** HTML ya saneado. */
  contentHtml: string;
  contentWarning: string | null;
  /** Los de su servidor, para el aviso y la encuesta. */
  emojis: { shortcode: string; url: string }[];
  url: string;
  hasAttachments: boolean;
  sensitive: boolean;
  createdAt: Date;
  deletedAt: Date | null;
  poll: RemotePoll | null;
  ownVotes: number[] | null;
}

export type RemotePostData = Omit<RemotePost, 'id' | 'deletedAt' | 'ownVotes'>;

export interface Boost {
  id: string;
  accountId: string;
  createdAt: Date;
  post: RemotePost;
}

export interface BoostRepository {
  add(boost: {
    accountId: string;
    postId: string;
    activityUri: string;
    createdAt: Date;
  }): Promise<void>;
  /** Solo si es de esa cuenta. */
  remove(accountId: string, activityUri: string): Promise<void>;
  /** De las cuentas indicadas, omitiendo publicaciones de los autores excluidos. */
  list(
    accountIds: string[],
    excludedAuthorIds: string[],
    limit: number,
    after: PageCursor | null,
  ): Promise<Boost[]>;
}

export interface RemotePostRepository {
  findById(id: string): Promise<RemotePost | null>;
  /** Respuestas a una publicación propia, sin las de los autores excluidos. */
  listReplies(
    postId: string,
    excludedAuthorIds: string[],
    limit: number,
  ): Promise<RemotePost[]>;
  findByUri(uri: string): Promise<RemotePost | null>;
  findByIds(ids: string[]): Promise<RemotePost[]>;
  /** False si ya se había votado. */
  saveOwnVotes(id: string, options: number[]): Promise<boolean>;
  /** No sobrescribe: un Create repetido o tardío no resucita nada. */
  insert(post: RemotePostData): Promise<void>;
  /** Solo si es de esa cuenta y no está eliminada. */
  update(post: RemotePostData): Promise<void>;
  /** Las que citan con ese permiso. */
  listByQuoteAuthorization(uri: string): Promise<RemotePost[]>;
  /** Su autor ha retirado el permiso. */
  revokeQuote(id: string): Promise<void>;
  /** Deja una lápida aunque el Create aún no haya llegado. */
  markDeleted(uri: string, accountId: string): Promise<void>;
  /**
   * De las cuentas indicadas y, si se pide, las abiertas con alguna de las
   * etiquetas seguidas. Sin mensajes directos.
   */
  list(
    accountIds: string[],
    limit: number,
    after: PageCursor | null,
    followed?: { tags: string[]; excludedAccountIds: string[] },
  ): Promise<RemotePost[]>;
  /** Todo lo público que conoce la instancia. */
  listPublic(
    excludedAccountIds: string[],
    limit: number,
    after: PageCursor | null,
  ): Promise<RemotePost[]>;
  search(
    text: string,
    excludedAccountIds: string[],
    limit: number,
    after: PageCursor | null,
  ): Promise<RemotePost[]>;
  /** Respuestas conocidas a una publicación, de más antigua a más reciente. */
  listByReplyUri(uri: string): Promise<RemotePost[]>;
  listDirect(limit: number, after: PageCursor | null): Promise<RemotePost[]>;
}
