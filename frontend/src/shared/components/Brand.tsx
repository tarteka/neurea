import { DEFAULT_LOGO, useInstance } from '../instance';

/** Logotipo y nombre; la primera palabra va destacada. */
export function Brand() {
  const { name, logoUrl } = useInstance();
  const [first, ...rest] = name.split(' ');
  return (
    <span className="logo">
      <img src={logoUrl ?? DEFAULT_LOGO} alt="" width="36" height="36" />
      <span>
        {first} {rest.length > 0 && <span>{rest.join(' ')}</span>}
      </span>
    </span>
  );
}
