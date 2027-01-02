/** Lo que la federación necesita saber de los demás módulos. */
export interface ActorProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUpdatedAt: Date | null;
  manuallyApprovesFollowers: boolean;
  quotePolicy: 'anyone' | 'followers' | 'nobody';
  fields: { name: string; value: string }[];
  headerUpdatedAt: Date | null;
  createdAt: Date;
}

import type { Attachment } from '../../posts/domain/media.ts';
import type { PollDefinition } from '../../posts/domain/poll.ts';
import type { Mention } from '../../posts/domain/mention.ts';
import type { PostFormat } from '../../posts/domain/post.ts';
import type { PostQuote } from '../../posts/domain/quote.ts';
import type { Visibility } from '../../posts/domain/visibility.ts';

export interface LocalPost {
  format: PostFormat;
  visibility: Visibility;
  mentions: Mention[];
  tags: string[];
  attachments: Attachment[];
  poll: PollDefinition | null;
  quote: PostQuote | null;
  contentWarning: string | null;
  sensitive: boolean;
  remoteParent: { uri: string } | null;
  editedAt: Date | null;
  id: string;
  authorId: string;
  content: string;
  inReplyToId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface ActorSource {
  find(): Promise<ActorProfile | null>;
}

export interface PostSource {
  findById(id: string): Promise<LocalPost | null>;
  list(
    limit: number,
    cursor: string | undefined,
  ): Promise<{
    items: LocalPost[];
    nextCursor: string | null;
  }>;
  count(): Promise<number>;
}
