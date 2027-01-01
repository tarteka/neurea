import { InvalidInputError } from '../../../shared/domain/errors.ts';
import {
  type FollowedTagRepository,
  MAX_FOLLOWED_TAGS,
  MAX_TAG_SERVERS,
  type TagFeed,
} from '../domain/followed-tags.ts';

const TAG = /^[\p{L}\p{N}_]{1,100}$/u;
const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/;

export function followedTagUseCases(deps: {
  repository: FollowedTagRepository;
  feed: TagFeed;
  /** Descarga y guarda una publicación. False si ya estaba o no se admite. */
  bring(uri: string): Promise<boolean>;
}) {
  const { repository } = deps;
  let running: Promise<{ added: number; failed: string[] }> | null = null;

  const normalize = (input: string) => {
    const tag = input.trim().replace(/^#/, '').normalize('NFC').toLowerCase();
    if (!TAG.test(tag))
      throw new InvalidInputError('La etiqueta no es válida.', 'tag_invalid');
    return tag;
  };

  const state = async () => ({
    tags: await repository.tags(),
    servers: await repository.servers(),
  });

  async function collect() {
    const { tags, servers } = await state();
    const failed = new Set<string>();
    let added = 0;
    for (const host of servers) {
      for (const tag of tags) {
        const uris = await deps.feed(host, tag);
        if (!uris) {
          failed.add(host);
          continue;
        }
        for (const uri of uris) {
          if (await deps.bring(uri).catch(() => false)) added += 1;
        }
      }
    }
    return { added, failed: [...failed] };
  }

  return {
    state,
    async follow(input: string) {
      const tag = normalize(input);
      const tags = await repository.tags();
      if (!tags.includes(tag) && tags.length >= MAX_FOLLOWED_TAGS) {
        throw new InvalidInputError(
          `Máximo ${MAX_FOLLOWED_TAGS} etiquetas.`,
          'too_many_tags',
          { max: MAX_FOLLOWED_TAGS },
        );
      }
      await repository.add(tag);
      return state();
    },
    async unfollow(input: string) {
      await repository.remove(normalize(input));
      return state();
    },
    async setServers(input: string[]) {
      const hosts = [
        ...new Set(input.map((host) => host.trim().toLowerCase()).filter(Boolean)),
      ];
      if (hosts.length > MAX_TAG_SERVERS || !hosts.every((host) => HOST.test(host))) {
        throw new InvalidInputError(
          `Indica hasta ${MAX_TAG_SERVERS} dominios, como mastodon.social.`,
          'tag_servers',
          { max: MAX_TAG_SERVERS },
        );
      }
      await repository.setServers(hosts);
      return state();
    },
    /** Trae lo nuevo. Si ya se está haciendo, espera a esa misma búsqueda. */
    refresh() {
      running ??= collect().finally(() => {
        running = null;
      });
      return running;
    },
  };
}
