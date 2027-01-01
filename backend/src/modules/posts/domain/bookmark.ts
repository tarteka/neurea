/** Publicaciones guardadas en privado. No se federan. */
import type { PageCursor } from '../../../shared/domain/cursor.ts';

export interface BookmarkTarget {
  kind: 'local' | 'remote';
  id: string;
}

export interface Bookmark extends PageCursor {
  target: BookmarkTarget;
}

export interface BookmarkRepository {
  /** Guardar dos veces no hace nada. */
  add(target: BookmarkTarget): Promise<void>;
  remove(target: BookmarkTarget): Promise<void>;
  /** Cuáles de estas publicaciones, propias o remotas, están guardadas. */
  among(postIds: string[]): Promise<Set<string>>;
  /** De la más reciente a la más antigua, sin lo borrado ni lo oculto. */
  list(
    limit: number,
    after: PageCursor | null,
    hiddenAccountIds: string[],
  ): Promise<Bookmark[]>;
}
