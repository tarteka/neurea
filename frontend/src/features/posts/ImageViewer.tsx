import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';

interface ImageViewerProps {
  url: string;
  description: string;
  onClose(): void;
}

/** La imagen ampliada sobre la página. Se cierra con Esc, con la X o fuera. */
export function ImageViewer({ url, description, onClose }: ImageViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);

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
        if ((event.target as Element).tagName !== 'IMG') onClose();
      }}
    >
      <button
        type="button"
        className="action"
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
    </dialog>,
    document.body,
  );
}
