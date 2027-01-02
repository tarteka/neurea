import type { PageCursor } from '../../../shared/domain/cursor.ts';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import type { Attachment } from './media.ts';
import type { Mention } from './mention.ts';
import type { PollDefinition } from './poll.ts';
import type { PostQuote } from './quote.ts';
import type { Visibility } from './visibility.ts';

/** Publicación de otro servidor a la que se responde. */
export interface RemoteParent {
  id: string;
  uri: string;
  url: string;
  actorUri: string;
  handle: string;
  /** Página del autor. */
  authorUrl: string;
}

export const POST_FORMATS = ['plain', 'markdown'] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export interface Post {
  id: string;
  authorId: string;
  /** Cómo se interpreta el texto. */
  format: PostFormat;
  /** Tal como se escribió. Vacío si la publicación se eliminó o solo tiene imágenes. */
  content: string;
  inReplyToId: string | null;
  visibility: Visibility;
  remoteParent: RemoteParent | null;
  mentions: Mention[];
  tags: string[];
  attachments: Attachment[];
  poll: PollDefinition | null;
  quote: PostQuote | null;
  /** Texto que se ve antes que la publicación, que queda plegada. */
  contentWarning: string | null;
  /** Los adjuntos se muestran difuminados. */
  sensitive: boolean;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
}

/** Límite de fábrica; el de cada instancia se elige en la configuración. */
export const POST_MAX_LENGTH = 500;
export const WARNING_MAX_LENGTH = 200;

/** El aviso de contenido va en una línea; vacío es no tenerlo. */
export function normalizeWarning(input: string | null | undefined): string | null {
  const warning = (input ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if ([...warning].length > WARNING_MAX_LENGTH) {
    throw new InvalidInputError(
      `El aviso de contenido admite hasta ${WARNING_MAX_LENGTH} caracteres.`,
      'warning_too_long',
      { max: WARNING_MAX_LENGTH },
    );
  }
  if (/\p{Cc}/u.test(warning)) {
    throw new InvalidInputError(
      'El aviso contiene caracteres no válidos.',
      'warning_chars',
    );
  }
  return warning || null;
}

/** Normaliza el texto y comprueba que se puede publicar. */
export function normalizeContent(
  input: string,
  allowEmpty = false,
  maxLength = POST_MAX_LENGTH,
): string {
  const content = input.replace(/\r\n?/g, '\n').normalize('NFC').trim();
  if (!content && !allowEmpty) {
    throw new InvalidInputError('La publicación está vacía.', 'post_empty');
  }
  if ([...content].length > maxLength) {
    throw new InvalidInputError(`Máximo ${maxLength} caracteres.`, 'post_too_long', {
      max: maxLength,
    });
  }
  // Caracteres de control, salvo salto de línea y tabulador.
  if (/[^\P{Cc}\n\t]/u.test(content)) {
    throw new InvalidInputError('El texto contiene caracteres no válidos.', 'text_chars');
  }
  return content;
}

/** Aviso a quien quiera difundir los cambios (federación). */
export interface PostPublisher {
  postPublished(post: Post): Promise<void>;
  /** `previous`: a quién se mencionaba antes, para que también reciba el cambio. */
  postUpdated(post: Post, previous: Mention[]): Promise<void>;
  postDeleted(post: Post): Promise<void>;
}

export type NewPost = Pick<
  Post,
  | 'authorId'
  | 'content'
  | 'format'
  | 'inReplyToId'
  | 'visibility'
  | 'remoteParent'
  | 'mentions'
  | 'tags'
  | 'attachments'
  | 'poll'
  | 'quote'
  | 'contentWarning'
  | 'sensitive'
>;

export interface PostFilter {
  /** Solo las de visibilidad pública, sin las «no listadas». */
  publicOnly?: boolean;
  tag?: string | undefined;
  /** Solo las que puede leer cualquiera. */
  open?: boolean;
  direct?: boolean;
  /** Búsqueda por texto: incluye cualquier visibilidad. */
  text?: string;
}

export interface PostRepository {
  insert(post: NewPost): Promise<Post>;
  findById(id: string): Promise<Post | null>;
  /**
   * No eliminadas, de más reciente a más antigua, posteriores a `after`. Los
   * mensajes directos solo salen si se piden.
   */
  list(limit: number, after: PageCursor | null, filter?: PostFilter): Promise<Post[]>;
  /** Respuestas directas no eliminadas, de más antigua a más reciente. */
  listReplies(id: string, limit: number): Promise<Post[]>;
  /** Null si no existe, no es suya o está eliminada. */
  update(
    id: string,
    authorId: string,
    changes: Pick<
      Post,
      | 'content'
      | 'format'
      | 'mentions'
      | 'tags'
      | 'attachments'
      | 'contentWarning'
      | 'sensitive'
      | 'editedAt'
    >,
  ): Promise<Post | null>;
  /** Respuestas directas, también las eliminadas, para recomponer conversaciones. */
  children(parent: { id?: string; remoteUri?: string }): Promise<Post[]>;
  /** Borra el texto y marca la fecha. False si no había nada que borrar. */
  markDeleted(id: string, authorId: string): Promise<boolean>;
  /** Cambia en qué quedó el permiso de lo que cita. */
  setQuote(id: string, quote: PostQuote): Promise<void>;
  /** Las que citan con ese permiso. */
  listByQuoteAuthorization(uri: string): Promise<Post[]>;
  /** Las que puede leer cualquiera. */
  count(): Promise<number>;
}
