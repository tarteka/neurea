import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { remoteAccount } from '../../accounts/infrastructure/accounts.schema.ts';
import { localAccount } from '../../identity/infrastructure/identity.schema.ts';
import type { Attachment } from '../domain/media.ts';
import type { Mention } from '../domain/mention.ts';
import type { PollDefinition, RemotePoll } from '../domain/poll.ts';
import { POST_FORMATS, type RemoteParent } from '../domain/post.ts';
import type { PostQuote } from '../domain/quote.ts';
import type { RemoteAttachment } from '../domain/remote-post.ts';
import { VISIBILITIES } from '../domain/visibility.ts';

// Milisegundos: la precisión de Date, necesaria para que el cursor sea exacto.
const instant = (name: string) => timestamp(name, { withTimezone: true, precision: 3 });

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
});

export const post = pgTable(
  'post',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    authorId: uuid('author_id')
      .notNull()
      .references(() => localAccount.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    format: text('format', { enum: POST_FORMATS }).notNull().default('plain'),
    // Las filas no se borran (quedan como lápida), así que la referencia no se rompe.
    inReplyToId: uuid('in_reply_to_id').references((): AnyPgColumn => post.id),
    mentions: jsonb('mentions').$type<Mention[]>().notNull().default([]),
    visibility: text('visibility', { enum: VISIBILITIES }).notNull().default('public'),
    remoteParent: jsonb('remote_parent').$type<RemoteParent>(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    attachments: jsonb('attachments').$type<Attachment[]>().notNull().default([]),
    poll: jsonb('poll').$type<PollDefinition>(),
    quote: jsonb('quote').$type<PostQuote>(),
    /** Cuándo se enviaron por última vez los resultados. */
    pollSentAt: instant('poll_sent_at'),
    contentWarning: text('content_warning'),
    sensitive: boolean('sensitive').notNull().default(false),
    createdAt: instant('created_at').notNull().defaultNow(),
    editedAt: instant('edited_at'),
    deletedAt: instant('deleted_at'),
  },
  (table) => [
    index('post_tags_idx').using('gin', table.tags),
    index('post_timeline_idx')
      .on(table.createdAt.desc(), table.id.desc())
      .where(sql`${table.deletedAt} is null`),
    index('post_in_reply_to_idx').on(table.inReplyToId),
  ],
);

/** Publicaciones de otros servidores. */
export const remotePost = pgTable(
  'remote_post',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => remoteAccount.id, { onDelete: 'cascade' }),
    uri: text('uri').notNull().unique(),
    contentHtml: text('content_html').notNull(),
    contentWarning: text('content_warning'),
    emojis: jsonb('emojis')
      .$type<{ shortcode: string; url: string }[]>()
      .notNull()
      .default([]),
    url: text('url').notNull(),
    hasAttachments: boolean('has_attachments').notNull().default(false),
    /** La marca su autor. */
    sensitive: boolean('sensitive').notNull().default(false),
    attachments: jsonb('attachments').$type<RemoteAttachment[]>().notNull().default([]),
    poll: jsonb('poll').$type<RemotePoll>(),
    /** Lo que hemos votado: posiciones de las opciones. */
    ownVotes: jsonb('own_votes').$type<number[]>(),
    visibility: text('visibility', { enum: VISIBILITIES }).notNull().default('public'),
    inReplyToUri: text('in_reply_to_uri'),
    /** Publicación que cita, sea de quien sea. */
    quoteUri: text('quote_uri'),
    /** El permiso del autor citado, si su servidor lo da. */
    quoteAuthorizationUri: text('quote_authorization_uri'),
    /** Solo entonces se enseña la cita. */
    quoteApproved: boolean('quote_approved').notNull().default(false),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    mentions: jsonb('mentions').$type<Mention[]>().notNull().default([]),
    /** Publicación propia a la que responde. */
    replyToPostId: uuid('reply_to_post_id').references(() => post.id),
    createdAt: instant('created_at').notNull(),
    deletedAt: instant('deleted_at'),
  },
  (table) => [
    index('remote_post_reply_idx').on(table.replyToPostId),
    index('remote_post_public_idx')
      .on(table.createdAt.desc(), table.id.desc())
      .where(sql`${table.visibility} = 'public' and ${table.deletedAt} is null`),
    index('remote_post_reply_uri_idx').on(table.inReplyToUri),
    index('remote_post_quote_uri_idx').on(table.quoteUri),
    index('remote_post_quote_authorization_idx').on(table.quoteAuthorizationUri),
    index('remote_post_tags_idx').using('gin', table.tags),
    index('remote_post_account_idx').on(
      table.accountId,
      table.createdAt.desc(),
      table.id.desc(),
    ),
  ],
);

/** Favoritos y republicaciones propios sobre publicaciones remotas. */
export const reaction = pgTable(
  'reaction',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => remotePost.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['like', 'boost'] }).notNull(),
    activityUri: text('activity_uri').notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.kind] })],
);

/** Republicaciones recibidas de las cuentas que seguimos. */
export const boost = pgTable(
  'boost',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => remoteAccount.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => remotePost.id, { onDelete: 'cascade' }),
    activityUri: text('activity_uri').notNull().unique(),
    createdAt: instant('created_at').notNull().defaultNow(),
  },
  (table) => [
    unique('boost_once').on(table.accountId, table.postId),
    index('boost_timeline_idx').on(table.createdAt.desc(), table.id.desc()),
  ],
);

/** Vistas previas de enlaces. Se pueden borrar: se vuelven a pedir. */
export const linkCard = pgTable('link_card', {
  id: uuid('id').primaryKey().defaultRandom(),
  url: text('url').notNull().unique(),
  title: text('title'),
  description: text('description').notNull().default(''),
  image: bytea('image'),
  fetchedAt: instant('fetched_at').notNull().defaultNow(),
});

export const media = pgTable('media', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id')
    .notNull()
    .references(() => localAccount.id, { onDelete: 'cascade' }),
  data: bytea('data').notNull(),
  mediaType: text('media_type').notNull().default('image/webp'),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  /** Texto alternativo puesto al subir, hasta que se publica. */
  description: text('description').notNull().default(''),
  // Null mientras no se publica.
  postId: uuid('post_id').references(() => post.id, { onDelete: 'cascade' }),
  createdAt: instant('created_at').notNull().defaultNow(),
});

/** Guardadas en privado: propias o remotas. */
export const bookmark = pgTable(
  'bookmark',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    postId: uuid('post_id')
      .unique()
      .references(() => post.id, { onDelete: 'cascade' }),
    remotePostId: uuid('remote_post_id')
      .unique()
      .references(() => remotePost.id, { onDelete: 'cascade' }),
    createdAt: instant('created_at').notNull().defaultNow(),
  },
  (table) => [
    check(
      'bookmark_one_target',
      sql`num_nonnulls(${table.postId}, ${table.remotePostId}) = 1`,
    ),
    index('bookmark_created_idx').on(table.createdAt.desc(), table.id.desc()),
  ],
);

/** Votos recibidos en las encuestas propias. */
export const pollVote = pgTable(
  'poll_vote',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => post.id, { onDelete: 'cascade' }),
    actorUri: text('actor_uri').notNull(),
    option: integer('option').notNull(),
    createdAt: instant('created_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.actorUri, table.option] })],
);

/** Permisos dados para citar publicaciones propias. */
export const quoteAuthorization = pgTable(
  'quote_authorization',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    postId: uuid('post_id')
      .notNull()
      .references(() => post.id, { onDelete: 'cascade' }),
    actorUri: text('actor_uri').notNull(),
    quotingUri: text('quoting_uri').notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [unique('quote_authorization_once').on(table.postId, table.quotingUri)],
);

/** Fijadas en el perfil. */
export const pinnedPost = pgTable('pinned_post', {
  postId: uuid('post_id')
    .primaryKey()
    .references(() => post.id, { onDelete: 'cascade' }),
  createdAt: instant('created_at').notNull().defaultNow(),
});
