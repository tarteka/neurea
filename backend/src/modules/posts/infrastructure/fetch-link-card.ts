import { htmlToText } from '../../../shared/html/sanitize.ts';
import { toWebp } from '../../../shared/images/webp.ts';
import { safeGetBytes } from '../../../shared/net/safe-get.ts';
import type { FetchedCard } from '../domain/link-card.ts';

const PAGE_BYTES = 1024 * 1024;
const IMAGE_BYTES = 5 * 1024 * 1024;

const META = /<meta\s[^>]*>/gi;
const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Lo que la página dice de sí misma: Open Graph, Twitter o su título. */
export function readMetadata(html: string) {
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(META)) {
    const attributes = new Map(
      [...tag.matchAll(ATTRIBUTE)].map((a) => [a[1]!.toLowerCase(), a[2] ?? a[3] ?? '']),
    );
    const key = attributes.get('property') ?? attributes.get('name');
    const value = attributes.get('content');
    if (key && value && !meta.has(key)) meta.set(key.toLowerCase(), value);
  }
  const first = (...keys: string[]) =>
    keys.map((key) => meta.get(key)).find(Boolean) ?? '';
  const clean = (text: string, max: number) =>
    htmlToText(text).replace(/\s+/g, ' ').slice(0, max);
  const pageTitle = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '';
  return {
    title: clean(first('og:title', 'twitter:title') || pageTitle, 200),
    description: clean(
      first('og:description', 'twitter:description', 'description'),
      400,
    ),
    image: first('og:image', 'twitter:image').replaceAll('&amp;', '&'),
  };
}

export function linkCardFetcher(options: { allowPrivateAddress?: boolean } = {}) {
  return async (url: string): Promise<FetchedCard | null> => {
    const page = await safeGetBytes(url, {
      accept: 'text/html',
      maxBytes: PAGE_BYTES,
      // Lo que interesa va al principio.
      truncate: true,
      ...options,
    });
    if (!page) return null;
    const { title, description, image } = readMetadata(page.toString());
    if (!title) return null;
    let thumbnail: Uint8Array | null = null;
    if (image && URL.canParse(image, url)) {
      const data = await safeGetBytes(new URL(image, url).href, {
        accept: 'image/webp,image/png,image/jpeg',
        maxBytes: IMAGE_BYTES,
        ...options,
      });
      if (data) {
        thumbnail = await toWebp(data, { width: 600, height: 315, fit: 'cover' }).then(
          (result) => result.data,
          () => null,
        );
      }
    }
    return { title, description, image: thumbnail };
  };
}
