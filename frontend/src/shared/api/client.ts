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
  401: 'La sesión no es válida. Vuelve a iniciar sesión.',
  403: 'El servidor ha rechazado la petición.',
  404: 'No se ha encontrado.',
  410: 'Esta publicación se ha eliminado.',
  413: 'El archivo es demasiado grande.',
  429: 'Demasiados intentos. Espera unos minutos.',
};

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
    throw new ApiError(0, 'No se puede conectar con el servidor.');
  }

  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    if (response.status === 401) unauthorizedListener?.();
    throw new ApiError(
      response.status,
      detail?.message ?? MESSAGES[response.status] ?? 'Algo ha fallado en el servidor.',
      detail?.error,
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Ha ocurrido un error inesperado.';
