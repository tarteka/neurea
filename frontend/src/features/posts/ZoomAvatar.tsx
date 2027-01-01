import { useState } from 'react';
import { Avatar } from '../../shared/components/Avatar';
import { t } from '../../shared/i18n';
import { ImageViewer } from './ImageViewer';

/** El avatar grande de un perfil, que se puede ver ampliado. */
export function ZoomAvatar({ url, name }: { url: string | null; name: string }) {
  const [open, setOpen] = useState(false);
  // Sin imagen no hay nada que ampliar.
  if (!url) return <Avatar url={url} name={name} size="large" />;
  return (
    <>
      <button
        type="button"
        className="avatar-zoom"
        aria-label={t('media.enlargeAvatar')}
        title={t('media.enlargeAvatar')}
        onClick={() => setOpen(true)}
      >
        <Avatar url={url} name={name} size="large" />
      </button>
      {open && (
        <ImageViewer
          images={[
            {
              url,
              // El pie es texto: sin los códigos de los emoticonos propios.
              description: t('media.avatarOf', {
                name: name.replace(/:[a-z0-9_]+:/gi, '').trim(),
              }),
            },
          ]}
          start={0}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
