import type { PageCursor } from '../../../shared/domain/cursor.ts';

export type NotificationKind = 'follow' | 'favourite' | 'boost' | 'mention' | 'quote';

export interface NotificationData {
  kind: NotificationKind;
  /** Quién lo ha hecho. */
  accountId: string;
  /** Publicación propia a la que se refiere. */
  postId: string | null;
  /** Publicación remota que nos menciona. */
  remotePostId: string | null;
}

export interface Notification extends NotificationData {
  id: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface NotificationRepository {
  /** No duplica: el mismo aviso dos veces es uno. False si ya estaba. */
  add(data: NotificationData): Promise<boolean>;
  remove(data: Pick<NotificationData, 'kind' | 'accountId' | 'postId'>): Promise<void>;
  list(limit: number, after: PageCursor | null): Promise<Notification[]>;
  unreadCount(): Promise<number>;
  /** Cuántos avisos de cada tipo tiene cada publicación propia. */
  countByPost(
    postIds: string[],
  ): Promise<{ postId: string; kind: NotificationKind; total: number }[]>;
  markAllRead(): Promise<void>;
  markReadUntil(date: Date): Promise<void>;
  find(id: string): Promise<Notification | null>;
  /** Deja de mostrarse, sin dejar de contar como favorito o republicación. */
  dismiss(id: string): Promise<void>;
  dismissAll(): Promise<void>;
  accountIds(): Promise<string[]>;
  removeByAccounts(accountIds: string[]): Promise<void>;
}
