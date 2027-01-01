import type { FetchedCard, LinkCard, LinkCardRepository } from '../domain/link-card.ts';

/** Una página que falló se vuelve a intentar pasado este tiempo. */
const RETRY_MS = 24 * 60 * 60 * 1000;
const CONCURRENT = 4;

export function linkCardUseCases(deps: {
  cards: LinkCardRepository;
  /** Null si la página no sirve para una vista previa. */
  fetch: (url: string) => Promise<FetchedCard | null>;
}) {
  const running = new Map<string, Promise<void>>();

  function bring(url: string): Promise<void> {
    let task = running.get(url);
    if (task) return task;
    task = deps
      .fetch(url)
      .catch(() => null)
      .then((card) => deps.cards.save(url, card))
      // Sin vista previa la publicación se ve igual.
      .catch(() => {})
      .finally(() => running.delete(url));
    running.set(url, task);
    return task;
  }

  const stale = (card: LinkCard | undefined) =>
    !card || (card.title === null && Date.now() - card.fetchedAt.getTime() > RETRY_MS);

  return {
    image: (id: string) => deps.cards.image(id),

    /** Trae la de un enlace antes de enseñar lo que se acaba de escribir. */
    async prepare(url: string | null) {
      if (!url) return;
      const [known] = await deps.cards.findByUrls([url]);
      if (stale(known)) await bring(url);
    },

    /** Las ya guardadas. Las que faltan se piden sin hacer esperar. */
    async forUrls(urls: string[]): Promise<Map<string, LinkCard>> {
      const wanted = [...new Set(urls)];
      const found = new Map(
        (wanted.length ? await deps.cards.findByUrls(wanted) : []).map((c) => [c.url, c]),
      );
      for (const url of wanted) {
        if (running.size >= CONCURRENT) break;
        if (stale(found.get(url))) void bring(url);
      }
      return new Map([...found].filter(([, card]) => card.title !== null));
    },
  };
}

export type LinkCardUseCases = ReturnType<typeof linkCardUseCases>;

export const presentCard = (card: LinkCard | undefined) =>
  card && card.title !== null
    ? {
        url: card.url,
        title: card.title,
        description: card.description,
        imageUrl: card.hasImage
          ? `/api/link-cards/${card.id}/image?v=${card.fetchedAt.getTime()}`
          : null,
      }
    : null;

export type CardView = ReturnType<typeof presentCard>;
