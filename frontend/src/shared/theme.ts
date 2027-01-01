export type Theme = 'system' | 'light' | 'dark';

const KEY = 'theme';

export function storedTheme(): Theme {
  const value = localStorage.getItem(KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function applyTheme(theme: Theme): void {
  if (theme === 'system') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = theme;
  localStorage.setItem(KEY, theme);
}

export const ACCENTS = [
  { id: 'green', label: 'Verde' },
  { id: 'blue', label: 'Azul' },
  { id: 'purple', label: 'Morado' },
  { id: 'pink', label: 'Rosa' },
  { id: 'orange', label: 'Naranja' },
  { id: 'yellow', label: 'Ámbar' },
] as const;

export type Accent = (typeof ACCENTS)[number]['id'];

const ACCENT_KEY = 'accent';

export function storedAccent(): Accent {
  const value = localStorage.getItem(ACCENT_KEY);
  return ACCENTS.find((accent) => accent.id === value)?.id ?? 'green';
}

export function applyAccent(accent: Accent): void {
  document.documentElement.dataset['accent'] = accent;
  localStorage.setItem(ACCENT_KEY, accent);
}
