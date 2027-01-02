/** Silenciar los avisos de una conversación. */
import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { Post, PostRepository } from '../../posts/domain/post.ts';
import type { RemotePost, RemotePostRepository } from '../../posts/domain/remote-post.ts';
import type { MutedThreadRepository } from '../domain/muted-thread.ts';

const MAX_DEPTH = 100;

type Node = { post: Post; remote?: never } | { post?: never; remote: RemotePost };

export function threadUseCases(deps: {
  muted: MutedThreadRepository;
  posts: Pick<PostRepository, 'findById'>;
  remotePosts: Pick<RemotePostRepository, 'findById' | 'findByUri'>;
  localUri(post: Post): string;
  localId(uri: string): string | null;
}) {
  async function find(id: string): Promise<Node | null> {
    const remote = await deps.remotePosts.findById(id);
    if (remote) return { remote };
    const post = await deps.posts.findById(id);
    return post && { post };
  }

  /**
   * La publicación y todo lo que tiene encima, hasta donde se conoce: solo con lo
   * guardado, sin pedir nada a otros servidores.
   */
  async function chain(id: string): Promise<string[]> {
    const uris = new Set<string>();
    let node = await find(id);
    while (node && uris.size < MAX_DEPTH) {
      const uri = node.remote ? node.remote.uri : deps.localUri(node.post);
      if (uris.has(uri)) break;
      uris.add(uri);
      const parentId = node.remote ? node.remote.replyToPostId : node.post.inReplyToId;
      if (parentId) {
        node = await find(parentId);
        continue;
      }
      const parent = node.remote
        ? node.remote.inReplyToUri
        : (node.post.remoteParent?.uri ?? null);
      if (!parent) break;
      const own = deps.localId(parent);
      const known = own ? null : await deps.remotePosts.findByUri(parent);
      node = own ? await find(own) : known && { remote: known };
      // Aunque no la tengamos, sus otras respuestas son de la misma conversación.
      if (!node) uris.add(parent);
    }
    return [...uris];
  }

  async function existing(id: string): Promise<string[]> {
    const uris = await chain(id);
    if (!uris.length) throw new NotFoundError('No existe la publicación.');
    return uris;
  }

  return {
    async isMuted(id: string): Promise<boolean> {
      return deps.muted.includesAny(await existing(id));
    },
    async mute(id: string): Promise<void> {
      const uris = await existing(id);
      // Se guarda la más alta: así alcanza a todo lo que cuelga de ella.
      if (!(await deps.muted.includesAny(uris))) await deps.muted.add(uris.at(-1)!);
    },
    async unmute(id: string): Promise<void> {
      await deps.muted.remove(await existing(id));
    },
    /** ¿Alguna de estas publicaciones está en una conversación silenciada? */
    async silences(ids: (string | null)[]): Promise<boolean> {
      for (const id of ids) {
        if (id && (await deps.muted.includesAny(await chain(id)))) return true;
      }
      return false;
    },
  };
}
