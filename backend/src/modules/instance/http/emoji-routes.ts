import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import { MAX_IMAGE_BYTES } from '../../../shared/images/webp.ts';
import type { EmojiUseCases } from '../application/emojis.ts';
import { emojiPath } from '../domain/emoji.ts';

const paramsSchema = z.object({ shortcode: z.string().min(2).max(32) });
const querySchema = z.object({ category: z.string().max(100).optional() });

export function emojiRoutes(deps: {
  emojis: EmojiUseCases;
  requireSession: onRequestAsyncHookHandler;
}): FastifyPluginAsync {
  const { emojis } = deps;
  const authenticated = { onRequest: deps.requireSession };
  const list = async () => ({
    items: (await emojis.list()).map((emoji) => ({
      shortcode: emoji.shortcode,
      category: emoji.category,
      url: emojiPath(emoji),
    })),
  });

  return async (app) => {
    // Públicos: salen en el nombre y en lo que leen otros servidores.
    app.get('/emojis', list);

    app.get('/emojis/:shortcode', async (request, reply) => {
      const { shortcode } = parseInput(paramsSchema, request.params);
      return reply
        .header('cache-control', 'public, max-age=86400')
        .type('image/webp')
        .send(Buffer.from(await emojis.image(shortcode)));
    });

    app.delete('/emojis/:shortcode', authenticated, async (request) => {
      await emojis.remove(parseInput(paramsSchema, request.params).shortcode);
      return list();
    });

    // El cuerpo es la imagen tal cual. Ámbito propio para no aceptar binarios fuera.
    await app.register(async (upload) => {
      upload.removeAllContentTypeParsers();
      upload.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) =>
        done(null, body),
      );
      upload.put(
        '/emojis/:shortcode',
        { ...authenticated, bodyLimit: MAX_IMAGE_BYTES },
        async (request) => {
          const { shortcode } = parseInput(paramsSchema, request.params);
          await emojis.add(
            shortcode,
            Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0),
            parseInput(querySchema, request.query).category,
          );
          return list();
        },
      );
    });
  };
}
