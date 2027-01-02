import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import { MAX_PINS, type PinRepository } from '../domain/pin.ts';
import type { Post } from '../domain/post.ts';
import { isOpen } from '../domain/visibility.ts';

export function pinUseCases(deps: {
  pins: PinRepository;
  find(id: string): Promise<Post | null>;
  publisher?: {
    postPinned(post: Post): Promise<void>;
    postUnpinned(post: Post): Promise<void>;
  };
}) {
  const { pins, publisher } = deps;
  return {
    async has(postId: string): Promise<boolean> {
      return (await pins.list()).includes(postId);
    },
    async list(): Promise<Post[]> {
      const found = await Promise.all((await pins.list()).map((id) => deps.find(id)));
      return found.filter((post) => post !== null);
    },
    async set(accountId: string, postId: string, pinned: boolean): Promise<void> {
      const post = await deps.find(postId);
      if (!post || post.deletedAt || post.authorId !== accountId) {
        throw new NotFoundError('No existe la publicación.');
      }
      const current = await pins.list();
      if (current.includes(postId) === pinned) return;
      if (!pinned) {
        await pins.remove(postId);
        return publisher?.postUnpinned(post);
      }
      // Lo fijado lo ve cualquiera en el perfil.
      if (!isOpen(post.visibility)) {
        throw new InvalidInputError(
          'Solo se fija lo público o no listado.',
          'pin_private',
        );
      }
      if (current.length >= MAX_PINS) {
        throw new InvalidInputError(
          `Máximo ${MAX_PINS} publicaciones fijadas.`,
          'too_many_pins',
          { max: MAX_PINS },
        );
      }
      await pins.add(postId);
      await publisher?.postPinned(post);
    },
  };
}
