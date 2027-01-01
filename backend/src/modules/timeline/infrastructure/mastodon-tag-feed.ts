// La API pública de Mastodon (y compatibles). Solo se usa para saber qué
// publicaciones hay: cada una se pide después a su servidor de origen.
import { z } from 'zod';
import { safeGet } from '../../../shared/net/safe-get.ts';
import { TAG_FEED_SIZE, type TagFeed } from '../domain/followed-tags.ts';

const statuses = z.array(z.object({ uri: z.url({ protocol: /^https?$/ }) }));

export function mastodonTagFeed(
  options: { allowPrivateAddress?: boolean } = {},
): TagFeed {
  return async (host, tag) => {
    const scheme = options.allowPrivateAddress ? 'http' : 'https';
    const body = await safeGet(
      `${scheme}://${host}/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=${TAG_FEED_SIZE}`,
      { accept: 'application/json', maxBytes: 2 * 1024 * 1024, ...options },
    );
    if (body === null) return null;
    try {
      return statuses
        .parse(JSON.parse(body))
        .slice(0, TAG_FEED_SIZE)
        .map((status) => status.uri);
    } catch {
      return null;
    }
  };
}
