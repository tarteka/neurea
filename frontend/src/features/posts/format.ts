import type { PostFormat } from './api';

const KEY = 'formato';

/** El último elegido en este navegador. */
export function savedFormat(): PostFormat {
  try {
    return localStorage.getItem(KEY) === 'markdown' ? 'markdown' : 'plain';
  } catch {
    return 'plain';
  }
}

export function rememberFormat(format: PostFormat) {
  try {
    localStorage.setItem(KEY, format);
  } catch {
    // Sin almacenamiento local solo se pierde la preferencia.
  }
}
