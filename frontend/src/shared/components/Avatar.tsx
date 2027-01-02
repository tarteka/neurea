import { useState } from 'react';

interface AvatarProps {
  url: string | null;
  size?: 'normal' | 'large';
}

/** Decorativo: el nombre siempre aparece escrito al lado. */
export function Avatar({ url, size = 'normal' }: AvatarProps) {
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
  // Sin imagen: el bocadillo del logotipo sobre unos hombros, con los colores elegidos.
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <path fill="currentColor" d="M11 64c0-11.5 9.4-17.5 21-17.5S53 52.5 53 64Z" />
      <g transform="translate(12.2 3.7) scale(.62)">
        <path
          fill="currentColor"
          d="M5 31C5 17 16 8 33 7c16-1 26 7 26 22 0 15-12 24-29 24h-4L13 59c-1.6.7-3-.8-2.4-2.4l2.8-8.3C8 44 5 38 5 31Z"
        />
        <path className="avatar-wave" d="M17 33q7-11 15-2t15-4" />
        <circle className="avatar-dot" cx="17" cy="33" r="4.3" />
        <circle className="avatar-dot" cx="32" cy="31" r="4.3" />
        <circle fill="#ffd48c" cx="47" cy="27" r="4.8" />
      </g>
    </svg>
  );
}
