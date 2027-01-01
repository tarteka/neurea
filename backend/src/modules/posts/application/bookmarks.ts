import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { BookmarkRepository, BookmarkTarget } from '../domain/bookmark.ts';

export function bookmarkUseCases(deps: {
  bookmarks: BookmarkRepository;
  exists(target: BookmarkTarget): Promise<boolean>;
}) {
  return {
    async set(target: BookmarkTarget, active: boolean): Promise<void> {
      if (!active) return deps.bookmarks.remove(target);
      if (!(await deps.exists(target))) {
        throw new NotFoundError('No existe la publicación.');
      }
      await deps.bookmarks.add(target);
    },
  };
}
