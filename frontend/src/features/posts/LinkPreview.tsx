import type { LinkCard } from './api';

export function LinkPreview({ card }: { card: LinkCard | null | undefined }) {
  if (!card) return null;
  return (
    <a className="link-card" href={card.url} target="_blank" rel="noopener noreferrer">
      {card.imageUrl && <img src={card.imageUrl} alt="" loading="lazy" />}
      <span className="muted">{new URL(card.url).hostname}</span>
      <span>
        <strong>{card.title}</strong>
      </span>
      {card.description && <span className="muted">{card.description}</span>}
    </a>
  );
}
