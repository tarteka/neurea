/** De más abierta a más cerrada. */
export const VISIBILITIES = ['public', 'unlisted', 'followers', 'direct'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** Se puede leer sin permiso y republicar. */
export const isOpen = (visibility: Visibility) =>
  visibility === 'public' || visibility === 'unlisted';
