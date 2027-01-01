import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import { MAX_IMAGE_BYTES } from '../../../shared/images/webp.ts';
import type { instanceUseCases } from '../application/settings.ts';
import { MAX_RETENTION_DAYS } from '../domain/settings.ts';

const settingsSchema = z.strictObject({
  name: z.string().max(1000),
  description: z.string().max(5000),
});

const retentionSchema = z.strictObject({
  days: z.number().int().min(0).max(MAX_RETENTION_DAYS),
});

export function instanceRoutes(
  deps: ReturnType<typeof instanceUseCases> & {
    requireSession: onRequestAsyncHookHandler;
    /** Cuenta de la instancia, para la pantalla de acceso. */
    handle: () => Promise<string | null>;
    sourceUrl: string | null;
  },
): FastifyPluginAsync {
  const authenticated = { onRequest: deps.requireSession };

  async function present() {
    const { name, description, logo } = await deps.get();
    return {
      name,
      description,
      handle: await deps.handle(),
      sourceUrl: deps.sourceUrl,
      logoUrl: logo && `/api/instance/logo?v=${logo.updatedAt.getTime()}`,
    };
  }

  return async (app) => {
    // Público: es lo que se ve sin sesión.
    app.get('/instance', present);

    app.get('/instance/logo', async (_request, reply) => {
      const { logo } = await deps.get();
      if (!logo) return reply.code(404).send({ error: 'not_found' });
      return reply
        .header('cache-control', 'public, max-age=86400')
        .type('image/webp')
        .send(Buffer.from(logo.data));
    });

    app.patch('/instance', authenticated, async (request) => {
      await deps.update(parseInput(settingsSchema, request.body));
      return present();
    });

    // Con sesión: no es asunto de quien llega a la pantalla de acceso.
    app.get('/instance/retention', authenticated, async () => ({
      days: (await deps.get()).retentionDays,
    }));

    app.put('/instance/retention', authenticated, async (request, reply) => {
      await deps.setRetentionDays(parseInput(retentionSchema, request.body).days);
      return reply.code(204).send();
    });

    app.delete('/instance/logo', authenticated, async () => {
      await deps.removeLogo();
      return present();
    });

    // El cuerpo es la imagen tal cual. Ámbito propio para no aceptar binarios fuera.
    await app.register(async (upload) => {
      upload.removeAllContentTypeParsers();
      upload.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) =>
        done(null, body),
      );
      upload.put(
        '/instance/logo',
        { ...authenticated, bodyLimit: MAX_IMAGE_BYTES },
        async (request) => {
          await deps.setLogo(
            Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0),
          );
          return present();
        },
      );
    });
  };
}
