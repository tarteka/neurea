import { t } from './i18n';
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
  { id: 'green', label: t('accent.green') },
  { id: 'blue', label: t('accent.blue') },
  { id: 'purple', label: t('accent.purple') },
  { id: 'pink', label: t('accent.pink') },
  { id: 'orange', label: t('accent.orange') },
  { id: 'yellow', label: t('accent.yellow') },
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
