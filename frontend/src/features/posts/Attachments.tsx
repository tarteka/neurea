import { useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import { ImageViewer } from './ImageViewer';
import { t } from '../../shared/i18n';

interface Attachment {
  url: string;
  description: string;
  mediaType?: string;
}

interface AttachmentsProps {
  items: Attachment[];
  /** Difuminados hasta pedir verlos. */
  sensitive?: boolean;
}

export function Attachments({ items, sensitive = false }: AttachmentsProps) {
  const [revealed, setRevealed] = useState(false);
  const [enlarged, setEnlarged] = useState<number | null>(null);
  if (items.length === 0) return null;
  const images = items.filter(isImage);
  const hidden = sensitive && !revealed;
  return (
    <div className={hidden ? 'media-set veiled' : 'media-set'}>
      <ul className="attachments">
        {items.map((item) => (
          <li key={item.url}>
            <Media
              {...item}
              hidden={hidden}
              onEnlarge={() => setEnlarged(images.indexOf(item))}
            />
          </li>
        ))}
      </ul>
      {hidden && (
        <button type="button" className="reveal" onClick={() => setRevealed(true)}>
          <Icon name="eye" />
          {t('media.sensitiveShow')}
        </button>
      )}
      {sensitive && revealed && (
        <button type="button" onClick={() => setRevealed(false)}>
          {t('media.hide')}
        </button>
      )}
      {enlarged !== null && (
        <ImageViewer images={images} start={enlarged} onClose={() => setEnlarged(null)} />
      )}
    </div>
  );
}

const kindOf = (mediaType = 'image/webp') => mediaType.split('/')[0];
const isImage = (item: Attachment) => kindOf(item.mediaType) === 'image';

/** Audio y vídeo se reproducen aquí; nada se descarga entero hasta darle al play. */
function Media(props: Attachment & { hidden: boolean; onEnlarge(): void }) {
  const { url, description, mediaType, hidden, onEnlarge } = props;
  const [showAlt, setShowAlt] = useState(false);
  const kind = kindOf(mediaType);
  if (kind === 'video' || kind === 'audio') {
    const Player = kind === 'video' ? 'video' : 'audio';
    return (
      <figure inert={hidden}>
        <Player
          src={url}
          controls={!hidden}
          preload="metadata"
          aria-label={description || kind}
        />
        {description && !hidden && (
          <figcaption className="muted">{description}</figcaption>
        )}
      </figure>
    );
  }
  if (kind !== 'image') {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" inert={hidden}>
        {description || t('media.viewFile')}
      </a>
    );
  }
  return (
    <figure inert={hidden}>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          // Con Ctrl o Mayús se sigue pudiendo abrir en otra pestaña.
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          onEnlarge();
        }}
      >
        <img
          src={url}
          alt={hidden ? '' : description || t('media.noDescription')}
          title={hidden ? undefined : description}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      </a>
      {description && !hidden && (
        <>
          <button
            type="button"
            className="alt-badge"
            aria-expanded={showAlt}
            onClick={() => setShowAlt(!showAlt)}
          >
            ALT
          </button>
          {showAlt && <figcaption className="muted">{description}</figcaption>}
        </>
      )}
    </figure>
  );
}
