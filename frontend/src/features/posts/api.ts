import type { CustomEmoji } from '../../shared/emoji/context';
import { request } from '../../shared/api/client';

export interface Author {
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export type Visibility = 'public' | 'unlisted' | 'followers' | 'direct';

export type PostFormat = 'plain' | 'markdown';

export interface LinkCard {
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
}

export interface Poll {
  options: { name: string; votes: number }[];
  multiple: boolean;
  expiresAt: string | null;
  closed: boolean;
  voters: number | null;
  ownVotes: number[] | null;
}

export interface NewPoll {
  options: string[];
  multiple: boolean;
  /** Segundos. */
  expiresIn: number;
}

/** Lo que cita una publicación propia, y en qué quedó el permiso de su autor. */
export interface OwnQuote {
  state: 'pending' | 'accepted' | 'rejected';
  url: string;
  /** Null si se denegó el permiso o ya no se puede leer. */
  post: QuotedPost | null;
}

export interface Post {
  quote?: OwnQuote | null;
  poll?: Poll | null;
  card?: LinkCard | null;
  visibility: Visibility;
  id: string;
  content: string;
  format: PostFormat;
  /** HTML generado por nuestro servidor a partir de `content`. */
  contentHtml: string;
  inReplyToId: string | null;
  replyingTo: { handle: string; url: string } | null;
  mentions: { handle: string; url: string }[];
  attachments: { id: string; url: string; mediaType: string; description: string }[];
  contentWarning: string | null;
  sensitive: boolean;
  createdAt: string;
  editedAt: string | null;
  author: Author;
  favourites: number;
  boosts: number;
  bookmarked: boolean;
}

export interface RemoteAuthor {
  bot?: boolean;
  emojis?: CustomEmoji[];
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface RemotePost {
  emojis?: CustomEmoji[];
  visibility: Visibility;
  kind: 'remote';
  poll?: Poll | null;
  card?: LinkCard | null;
  /** Id de la entrada en el timeline. */
  id: string;
  postId: string;
  liked: boolean;
  boosted: boolean;
  bookmarked: boolean;
  boostedBy?: RemoteAuthor | undefined;
  /** Filtro propio que le afecta. */
  filtered?: { phrase: string; action: 'warn' | 'hide' } | null;
  /** Saneado por el servidor. */
  contentHtml: string;
  contentWarning: string | null;
  url: string;
  hasAttachments: boolean;
  attachments: { url: string; mediaType: string; description: string }[];
  /** Los adjuntos no se muestran hasta pedirlo. */
  sensitive?: boolean;
  createdAt: string;
  author: RemoteAuthor;
  /** A quién más menciona, sin uno mismo ni el autor. */
  mentions?: string[];
  /** «hidden»: la cita a alguien bloqueado o silenciado. */
  quote?: { state: 'accepted'; post: QuotedPost } | { state: 'hidden' } | null;
}

export type QuotedPost = Pick<
  RemotePost,
  | 'postId'
  | 'contentHtml'
  | 'emojis'
  | 'contentWarning'
  | 'url'
  | 'hasAttachments'
  | 'attachments'
  | 'sensitive'
  | 'createdAt'
  | 'author'
> & {
  /** Es una publicación nuestra. */
  own?: boolean;
};

export type Entry = Post | RemotePost;

/** La publicación ajena deja de tener permiso para citar la nuestra. */
export const revokeQuote = (postId: string) =>
  request<void>(`/remote-posts/${postId}/quote`, { method: 'DELETE' });

export const refreshPost = (postId: string) =>
  request<RemotePost>(`/remote-posts/${postId}/refresh`, { method: 'POST' });
export const isRemote = (entry: Entry): entry is RemotePost => 'postId' in entry;

export interface PostPage {
  items: Entry[];
  nextCursor: string | null;
}

export interface Thread {
  post: Post;
  parent: Entry | { deleted: true } | null;
  replies: Entry[];
}

export const listPosts = (path: string, cursor: string | null, signal?: AbortSignal) =>
  request<PostPage>(
    cursor
      ? `${path}${path.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(cursor)}`
      : path,
    signal ? { signal } : {},
  );
export const getThread = (id: string, signal: AbortSignal) =>
  request<Thread>(`/posts/${encodeURIComponent(id)}`, { signal });
export interface NewPost {
  contentWarning?: string;
  sensitive?: boolean;
  content: string;
  format?: PostFormat;
  inReplyToId?: string | undefined;
  inReplyToRemoteId?: string | undefined;
  quoteId?: string | undefined;
  quoteRemoteId?: string | undefined;
  media?: { id: string; description: string }[];
  visibility?: Visibility;
  poll?: NewPoll | undefined;
}

export const createPost = (body: NewPost) =>
  request<Post>('/posts', { method: 'POST', body });
export const editPost = (
  id: string,
  content: string,
  media: { id: string; description: string }[],
  marks: { contentWarning: string | null; sensitive: boolean; format: PostFormat },
) =>
  request<Post>(`/posts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { content, media, ...marks },
  });
export const uploadMedia = (file: File) =>
  request<{ id: string }>('/media', { method: 'POST', body: file });
export const deletePost = (id: string) =>
  request<void>(`/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const setReaction = (postId: string, kind: 'like' | 'boost', active: boolean) =>
  request<void>(`/remote-posts/${encodeURIComponent(postId)}/${kind}`, {
    method: active ? 'PUT' : 'DELETE',
  });

export const votePoll = (postId: string, choices: number[]) =>
  request<void>(`/remote-posts/${encodeURIComponent(postId)}/vote`, {
    method: 'POST',
    body: { choices },
  });

export const isPinned = async (id: string, signal: AbortSignal) =>
  (await request<{ pinned: boolean }>(`/posts/${id}/pin`, { signal })).pinned;

export const setPinned = (id: string, pinned: boolean) =>
  request<void>(`/posts/${id}/pin`, { method: pinned ? 'PUT' : 'DELETE' });

export const setBookmark = (
  kind: 'posts' | 'remote-posts',
  id: string,
  active: boolean,
) => request<void>(`/${kind}/${id}/bookmark`, { method: active ? 'PUT' : 'DELETE' });

const threadMute = (id: string) => `/threads/${encodeURIComponent(id)}/mute`;
export const isThreadMuted = (id: string, signal: AbortSignal) =>
  request<{ muted: boolean }>(threadMute(id), { signal }).then((found) => found.muted);
export const setThreadMuted = (id: string, muted: boolean) =>
  request<void>(threadMute(id), { method: muted ? 'PUT' : 'DELETE' });
