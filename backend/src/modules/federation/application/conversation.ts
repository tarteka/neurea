/** Recompone una conversación entera, pidiendo a otros servidores lo que falta. */
import { NotFoundError } from '../../../shared/domain/errors.ts';
import type { Post, PostRepository } from '../../posts/domain/post.ts';
import type { RemotePost, RemotePostRepository } from '../../posts/domain/remote-post.ts';
import type { AccountLoader, IncomingNote, InboundUseCases } from './inbound.ts';

export interface RemoteNotes {
  /** `fresh`: sin dar por buena una copia guardada por el camino. */
  fetch(
    uri: string,
    options?: { fresh?: boolean },
  ): Promise<{
    note: IncomingNote;
    loadAuthor: AccountLoader;
    replyUris(limit: number): Promise<string[]>;
  } | null>;
}

export type ConversationNode =
  { kind: 'local'; post: Post } | { kind: 'remote'; post: RemotePost };

const MAX_NODES = 100;
const MAX_ANCESTORS = 20;
const MAX_FETCHES = 40;
const TIME_BUDGET_MS = 10_000;

export function conversationUseCases(deps: {
  posts: Pick<PostRepository, 'findById' | 'children'>;
  remotePosts: Pick<RemotePostRepository, 'findById' | 'findByUri' | 'listByReplyUri'>;
  remoteNotes: RemoteNotes;
  imported: InboundUseCases['imported'];
  /** La dirección ActivityPub de una publicación propia, y al revés. */
  localUri(post: Post): string;
  localId(uri: string): string | null;
  hiddenAccountIds(): Promise<string[]>;
}) {
  const { posts, remotePosts } = deps;

  /**
   * Límites de una sola consulta: cuántas peticiones fuera y durante cuánto. Con
   * `stored`, ninguna: solo lo que ya se tiene.
   */
  function fetcher(stored: boolean) {
    const deadline = Date.now() + TIME_BUDGET_MS;
    let left = stored ? 0 : MAX_FETCHES;
    const seen = new Map<string, ReturnType<RemoteNotes['fetch']>>();
    const budget = {
      partial: false,
      fetch(uri: string) {
        let found = seen.get(uri);
        if (!found) {
          if (left <= 0 || Date.now() > deadline) {
            budget.partial ||= !stored;
            return Promise.resolve(null);
          }
          left -= 1;
          found = deps.remoteNotes.fetch(uri);
          seen.set(uri, found);
        }
        return found;
      },
      async import(uri: string): Promise<RemotePost | null> {
        const known = await remotePosts.findByUri(uri);
        if (known) return known;
        const remote = await budget.fetch(uri);
        return remote && deps.imported(remote.note, remote.loadAuthor);
      },
    };
    return budget;
  }

  const uriOf = (node: ConversationNode) =>
    node.kind === 'local' ? deps.localUri(node.post) : node.post.uri;

  async function local(id: string): Promise<ConversationNode | null> {
    const post = await posts.findById(id);
    return post && { kind: 'local', post };
  }

  async function parentOf(node: ConversationNode, budget: ReturnType<typeof fetcher>) {
    if (node.kind === 'local') {
      const { inReplyToId, remoteParent } = node.post;
      if (inReplyToId) return local(inReplyToId);
      if (!remoteParent) return null;
    } else if (node.post.replyToPostId) {
      return local(node.post.replyToPostId);
    }
    const uri =
      node.kind === 'local' ? node.post.remoteParent!.uri : node.post.inReplyToUri;
    if (!uri) return null;
    const own = deps.localId(uri);
    if (own) return local(own);
    const post = await budget.import(uri);
    return post && ({ kind: 'remote', post } as const);
  }

  async function childrenOf(
    node: ConversationNode,
    budget: ReturnType<typeof fetcher>,
  ): Promise<ConversationNode[]> {
    const uri = uriOf(node);
    const own = await posts.children({
      ...(node.kind === 'local' && { id: node.post.id }),
      remoteUri: uri,
    });
    if (node.kind === 'remote' && !node.post.deletedAt) {
      const remote = await budget.fetch(uri);
      for (const reply of (await remote?.replyUris(MAX_FETCHES)) ?? []) {
        if (!deps.localId(reply)) await budget.import(reply);
      }
    }
    const others = await remotePosts.listByReplyUri(uri);
    return [
      ...own.map((post) => ({ kind: 'local', post }) as const),
      ...others.map((post) => ({ kind: 'remote', post }) as const),
    ].sort((a, b) => a.post.createdAt.getTime() - b.post.createdAt.getTime());
  }

  return {
    async of(id: string, { stored = false } = {}) {
      const hidden = new Set(await deps.hiddenAccountIds());
      const remote = await remotePosts.findById(id);
      const start: ConversationNode | null = remote
        ? { kind: 'remote', post: remote }
        : await local(id);
      if (!start || start.post.deletedAt) {
        throw new NotFoundError('No existe la publicación.');
      }
      const budget = fetcher(stored);

      let root = start;
      const above = new Set([uriOf(start)]);
      for (let depth = 0; depth < MAX_ANCESTORS; depth += 1) {
        const parent = await parentOf(root, budget);
        if (!parent || above.has(uriOf(parent))) break;
        above.add(uriOf(parent));
        root = parent;
      }

      // Recorrido en profundidad: cada respuesta queda debajo de lo que contesta.
      const items: { node: ConversationNode; depth: number; hidden: boolean }[] = [];
      const visited = new Set<string>();
      async function visit(node: ConversationNode, depth: number): Promise<void> {
        const uri = uriOf(node);
        if (visited.has(uri)) return;
        if (items.length >= MAX_NODES) {
          budget.partial = true;
          return;
        }
        visited.add(uri);
        const gone =
          node.post.deletedAt !== null ||
          (node.kind === 'remote' && hidden.has(node.post.accountId));
        const at = items.push({ node, depth, hidden: gone }) - 1;
        for (const child of await childrenOf(node, budget)) {
          await visit(child, depth + 1);
        }
        // Lo que ya no se ve solo se menciona si sostiene respuestas.
        if (gone && items.length === at + 1) items.pop();
      }
      await visit(root, 0);
      return { items, partial: budget.partial };
    },
  };
}
