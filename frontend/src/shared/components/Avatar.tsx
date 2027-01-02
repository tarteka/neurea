import { useState } from 'react';

interface AvatarProps {
  url: string | null;
  name: string;
  size?: 'normal' | 'large';
}

/** Decorativo: el nombre siempre aparece escrito al lado. */
export function Avatar({ url, name, size = 'normal' }: AvatarProps) {
  const className = size === 'large' ? 'avatar avatar-large' : 'avatar';
  // La dirección que falló: si cambia, se vuelve a intentar.
  const [broken, setBroken] = useState<string | null>(null);
  if (url && url !== broken) {
    return (
      <img
        className={className}
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(url)}
      />
    );
  }
  return (
    <span className={className} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
