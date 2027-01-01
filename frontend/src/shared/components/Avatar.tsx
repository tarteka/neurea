interface AvatarProps {
  url: string | null;
  name: string;
  size?: 'normal' | 'large';
}

/** Decorativo: el nombre siempre aparece escrito al lado. */
export function Avatar({ url, name, size = 'normal' }: AvatarProps) {
  const className = size === 'large' ? 'avatar avatar-large' : 'avatar';
  if (url)
    return <img className={className} src={url} alt="" referrerPolicy="no-referrer" />;
  return (
    <span className={className} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
