import { request as httpRequest, type OutgoingHttpHeaders } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { isPublicAddress, publicLookup } from './safe-get.ts';

/**
 * POST a una dirección elegida por otro, con las mismas protecciones que `safeGet`.
 * Devuelve el código de respuesta, o null si no se pudo enviar. Sin redirecciones.
 */
export function safePost(
  url: string,
  headers: OutgoingHttpHeaders,
  body: Buffer,
  { allowPrivateAddress = false }: { allowPrivateAddress?: boolean } = {},
): Promise<number | null> {
  if (!URL.canParse(url)) return Promise.resolve(null);
  const target = new URL(url);
  const secure = target.protocol === 'https:';
  if (!secure && !(allowPrivateAddress && target.protocol === 'http:')) {
    return Promise.resolve(null);
  }
  const host = target.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivateAddress && isIP(host) && !isPublicAddress(host)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const request = (secure ? httpsRequest : httpRequest)(
      target,
      {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(5000),
        ...(!allowPrivateAddress && { lookup: publicLookup }),
      },
      (response) => {
        // Solo interesa el código.
        response.destroy();
        resolve(response.statusCode ?? null);
      },
    );
    request.on('error', () => resolve(null));
    request.end(body);
  });
}
