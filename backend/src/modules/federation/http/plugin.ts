import type { Federation } from '@fedify/fedify';
import { fedifyPlugin } from '@fedify/fastify';
import type { FastifyInstance } from 'fastify';
import type { IncomingHttpHeaders } from 'node:http';
import { text } from 'node:stream/consumers';
import type { IsBlocked } from '../../moderation/domain/block.ts';

const NOTE_PATH = /^\/users\/[^/]+\/posts\/([0-9a-f-]{36})$/;

const INBOX_PATH = /^\/(users\/[^/]+\/)?inbox(\?|$)/;

/** IRI de la clave que dice haber firmado (aún sin verificar), sin el fragmento. */
export function signerOf(headers: IncomingHttpHeaders): string | null {
  const signature = [headers['signature'], headers['signature-input']].join(' ');
  const keyId = /keyid="([^"]+)"/i.exec(signature)?.[1];
  return keyId?.split('#')[0] ?? null;
}

function isDelete(body: string): boolean {
  try {
    return (JSON.parse(body) as { type?: unknown } | null)?.type === 'Delete';
  } catch {
    return false;
  }
}

/**
 * Registra Fedify sobre la instancia raíz. No puede ir en un plugin encapsulado: sus
 * URL no son rutas de Fastify y el hook no llegaría a ejecutarse.
 */
export function federationPlugin(
  federation: Federation<void>,
  origin: string,
  isBlocked: IsBlocked,
  profilePath: () => Promise<string | null>,
) {
  return async (app: FastifyInstance): Promise<void> => {
    // Antes de que Fedify pida la clave del firmante: a lo bloqueado no sale nada.
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'POST' || !INBOX_PATH.test(request.url)) return undefined;
      const signer = signerOf(request.headers);
      if (!signer || !(await isBlocked(signer))) return undefined;
      // Sus borrados sí pasan, porque solo quitan datos. Para comprobar la firma,
      // Fedify puede tener que pedirle la clave. El tamaño ya está limitado antes.
      const body = await text(request.raw);
      if (!isDelete(body)) {
        return reply.code(403).header('connection', 'close').send();
      }
      // El plugin de Fedify usa este cuerpo, ya leído.
      request.body = body;
      return undefined;
    });
    await app.register(fedifyPlugin, {
      federation,
      contextDataFactory: () => undefined,
      errorHandlers: {
        // Un navegador que abre una URL federada va a la página equivalente.
        onNotAcceptable: async (request: Request) => {
          const post = NOTE_PATH.exec(new URL(request.url).pathname)?.[1];
          const page = post ? `/publicaciones/${post}` : ((await profilePath()) ?? '/');
          return Response.redirect(new URL(page, origin), 302);
        },
      },
    });
  };
}
