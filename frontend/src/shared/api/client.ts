import { hasText, t } from '../i18n';
export class ApiError extends Error {
  override name = 'ApiError';
  readonly status: number;
  /** Identificador del error que da el servidor, si lo da. */
  readonly code: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const MESSAGES: Record<number, string> = {
  401: t('errors.session'),
  403: t('errors.forbidden'),
  404: t('errors.notFound'),
  410: t('errors.gone'),
  413: t('errors.tooLarge'),
  429: t('errors.tooMany'),
};

interface Detail {
  error?: string;
  message?: string;
  /** Identifica el mensaje, para decirlo en el idioma de quien lee. */
  code?: string;
  values?: Record<string, string | number>;
}

function serverMessage(status: number, detail: Detail | null): string {
  const key = `serverError.${detail?.code ?? detail?.error}`;
  // Sin traducción queda el texto del servidor, que está en español.
  if (hasText(key)) return String(t(key, detail?.values ?? {}));
  return detail?.message ?? MESSAGES[status] ?? t('errors.server');
}

let unauthorizedListener: (() => void) | undefined;
/** Avisa cuando el servidor deja de reconocer la sesión. */
export function onUnauthorized(listener: () => void): void {
  unauthorizedListener = listener;
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** Un Blob se envía tal cual; cualquier otra cosa, como JSON. */
  body?: unknown;
  signal?: AbortSignal;
}

export async function request<T>(path: string, options: Options = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const init: RequestInit = { method };
  if (signal) init.signal = signal;
  if (body instanceof Blob) {
    init.body = body;
    init.headers = { 'content-type': body.type || 'application/octet-stream' };
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, t('app.unreachable'));
  }

  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as Detail | null;
    if (response.status === 401) unauthorizedListener?.();
    throw new ApiError(
      response.status,
      serverMessage(response.status, detail),
      detail?.error,
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : t('errors.unexpected');
