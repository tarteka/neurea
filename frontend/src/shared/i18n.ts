import i18next, { type ParseKeys } from 'i18next';
import en from '../locales/en.json';
import es from '../locales/es.json';
import eu from '../locales/eu.json';
import enFlag from '../locales/flags/en.svg';
import esFlag from '../locales/flags/es.svg';
import euFlag from '../locales/flags/eu.svg';

/** Para añadir un idioma: su archivo en `locales/` y una línea aquí. */
export const LANGUAGES = {
  es: { name: 'Español', flag: esFlag, translation: es },
  eu: { name: 'Euskara', flag: euFlag, translation: eu },
  en: { name: 'English', flag: enFlag, translation: en },
};

export type Language = keyof typeof LANGUAGES;
export type TextKey = ParseKeys;

const KEY = 'language';

const isLanguage = (value: string | null | undefined): value is Language =>
  Boolean(value && value in LANGUAGES);

/** El elegido en Apariencia; `null` sigue al navegador. */
export function storedLanguage(): Language | null {
  const value = localStorage.getItem(KEY);
  return isLanguage(value) ? value : null;
}

/** El primero del navegador que tengamos; si ninguno, inglés. */
function browserLanguage(): Language {
  const found = navigator.languages
    .map((tag) => tag.split('-')[0]?.toLowerCase())
    .find(isLanguage);
  return found ?? 'en';
}

export const language: Language = storedLanguage() ?? browserLanguage();

void i18next.init({
  lng: language,
  fallbackLng: 'es',
  resources: Object.fromEntries(
    Object.entries(LANGUAGES).map(([code, { translation }]) => [code, { translation }]),
  ),
  // React ya escapa el texto.
  interpolation: { escapeValue: false },
  initAsync: false,
});
document.documentElement.lang = language;

export const t = i18next.t.bind(i18next);
export const hasText = (key: string): key is TextKey => i18next.exists(key);

/** Recarga la página: así cambian también los textos fijados al arrancar. */
export function changeLanguage(next: Language | null): void {
  if (next) localStorage.setItem(KEY, next);
  else localStorage.removeItem(KEY);
  location.reload();
}
