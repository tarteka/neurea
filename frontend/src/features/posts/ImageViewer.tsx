import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';

/** Lo que hay que deslizar el dedo para cambiar de imagen. */
const SWIPE = 50;

interface ImageViewerProps {
  /** Las imágenes de la publicación. */
  images: { url: string; description: string }[];
  /** Por cuál se empieza. */
  start: number;
  onClose(): void;
}

/**
 * La imagen ampliada sobre la página. Se cierra con Esc, con la X o fuera, y entre
 * las de una publicación se pasa con las flechas o deslizando.
 */
export function ImageViewer({ images, start, onClose }: ImageViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touched = useRef<number | null>(null);
  const [index, setIndex] = useState(start);
  const { url, description } = images[index]!;
  const several = images.length > 1;
  // Da la vuelta: tras la última viene la primera.
  const move = (step: number) =>
    setIndex((current) => (current + step + images.length) % images.length);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  // Fuera de la publicación, para no heredar los estilos de sus miniaturas.
  return createPortal(
    // Con teclado se cierra con Esc, que el diálogo ya atiende.
    <dialog
      ref={dialog}
      className="image-viewer"
      aria-label={t('media.enlarged')}
      onClose={onClose}
      onClick={(event) => {
        if (!(event.target as Element).closest('img, button')) onClose();
      }}
      onKeyDown={(event) => {
        if (several && event.key === 'ArrowLeft') move(-1);
        if (several && event.key === 'ArrowRight') move(1);
      }}
      onTouchStart={(event) => {
        touched.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const end = event.changedTouches[0]?.clientX;
        if (!several || touched.current === null || end === undefined) return;
        const distance = end - touched.current;
        if (Math.abs(distance) > SWIPE) move(distance > 0 ? -1 : 1);
      }}
    >
      <button
        type="button"
        className="action close"
        aria-label={t('common.close')}
        title={t('common.close')}
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
      <img
        src={url}
        alt={description || t('media.noDescription')}
        referrerPolicy="no-referrer"
      />
      {description && <p>{description}</p>}
      {several && (
        <>
          <button
            type="button"
            className="action previous"
            aria-label={t('media.previous')}
            title={t('media.previous')}
            onClick={() => move(-1)}
          >
            <Icon name="back" />
          </button>
          <button
            type="button"
            className="action next"
            aria-label={t('media.next')}
            title={t('media.next')}
            onClick={() => move(1)}
          >
            <Icon name="forward" />
          </button>
          <p role="status">
            {index + 1} / {images.length}
          </p>
        </>
      )}
    </dialog>,
    document.body,
  );
}
