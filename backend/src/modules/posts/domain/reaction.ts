/** Lo que hacemos con publicaciones de otros. */
import type { RemoteAccount } from '../../accounts/domain/remote-account.ts';
import type { RemotePost } from './remote-post.ts';
import type { PageCursor } from '../../../shared/domain/cursor.ts';

export type ReactionKind = 'like' | 'boost';

export interface Reaction {
  postId: string;
  kind: ReactionKind;
  /** IRI de nuestra actividad, necesaria para deshacerla. */
  activityUri: string;
}

export interface ReactionRepository {
  /** False si ya existía. */
  add(reaction: Reaction): Promise<boolean>;
  find(postId: string, kind: ReactionKind): Promise<Reaction | null>;
  remove(postId: string, kind: ReactionKind): Promise<void>;
  forPosts(postIds: string[]): Promise<Reaction[]>;
  /** Los favoritos que se siguen viendo, del último marcado al primero. */
  likes(
    limit: number,
    after: PageCursor | null,
    hiddenAccountIds: string[],
  ): Promise<{ postId: string; createdAt: Date }[]>;
}

export interface ReactionPublisher {
  createActivityUri(kind: ReactionKind): Promise<string>;
  react(reaction: Reaction, post: RemotePost, author: RemoteAccount): Promise<void>;
  undo(reaction: Reaction, post: RemotePost, author: RemoteAccount): Promise<void>;
}
