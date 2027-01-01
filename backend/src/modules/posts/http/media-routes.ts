import { Readable } from 'node:stream';
import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { mediaUseCases } from '../application/media.ts';
import { chunks, MAX_AV_BYTES } from '../domain/media.ts';
import { isOpen } from '../domain/visibility.ts';

const paramsSchema = z.object({ id: z.uuid() });

/** Un solo intervalo `bytes=a-b`. Null si la petición no lo pide o no se entiende. */
function parseRange(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  // `bytes=-n` son los últimos n.
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return { start, end };
}

export function mediaRoutes(
  deps: ReturnType<typeof mediaUseCases> & {
    requireSession: onRequestAsyncHookHandler;
  },
): FastifyPluginAsync {
  return async (app) => {
    app.get('/media/:id', async (request, reply) => {
      const found = await deps.published(parseInput(paramsSchema, request.params).id);
      if (!found) return reply.code(404).send({ error: 'not_found' });
      reply
        // Lo de seguidores y lo directo solo puede guardarlo quien lo pide.
        .header(
          'cache-control',
          `${isOpen(found.visibility) ? 'public' : 'private'}, max-age=86400`,
        )
        // Otros servidores y sus webs pueden incrustarlo.
        .header('cross-origin-resource-policy', 'cross-origin')
        .header('accept-ranges', 'bytes');
      // Los reproductores piden trozos para poder avanzar.
      const range = parseRange(request.headers.range, found.size);
      if (range && (range.start > range.end || range.start >= found.size)) {
        return reply.code(416).header('content-range', `bytes */${found.size}`).send();
      }
      const { start, end } = range ?? { start: 0, end: found.size - 1 };
      if (range) {
        reply.code(206).header('content-range', `bytes ${start}-${end}/${found.size}`);
      }
      reply.type(found.mediaType).header('content-length', end - start + 1);
      // Por trozos, para no tener el archivo entero en memoria en cada descarga.
      const read = (from: number, length: number) => deps.read(found.id, from, length);
      const body = request.method === 'HEAD' ? [] : chunks(read, start, end);
      return reply.send(Readable.from(body));
    });

    // El cuerpo es el archivo tal cual. Ámbito propio para no aceptar binarios fuera.
    await app.register(async (upload) => {
      upload.removeAllContentTypeParsers();
      upload.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) =>
        done(null, body),
      );
      upload.post(
        '/media',
        { onRequest: deps.requireSession, bodyLimit: MAX_AV_BYTES },
        async (request, reply) => {
          const input = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
          reply.code(201);
          return deps.upload(request.accountId, input);
        },
      );
    });
  };
}
