import type es from './locales/es.json';

// Las claves se comprueban al compilar contra el español.
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof es };
  }
}
