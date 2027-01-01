const dateFormat = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

const dayFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });

/** Como en Mastodon: «5 min», «3 h», «2 d» y, pasada una semana, la fecha. */
export function formatAge(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))} d`;
  return date.getFullYear() === new Date(now).getFullYear()
    ? dayFormat.format(date)
    : dateFormat.format(date);
}
