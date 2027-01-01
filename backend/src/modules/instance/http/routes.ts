import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import { MAX_IMAGE_BYTES } from '../../../shared/images/webp.ts';
import type { instanceUseCases } from '../application/settings.ts';
import {
  MAX_POST_LIMIT,
  MAX_RETENTION_DAYS,
  MIN_POST_LIMIT,
} from '../domain/settings.ts';

const settingsSchema = z.strictObject({
  name: z.string().max(1000),
  description: z.string().max(5000),
  maxPostLength: z.number().int().min(MIN_POST_LIMIT).max(MAX_POST_LIMIT).optional(),
});

const retentionSchema = z.strictObject({
  days: z.number().int().min(0).max(MAX_RETENTION_DAYS),
});

const botsSchema = z.strictObject({ hide: z.boolean() });

const APP_ICONS = [
  { id: 'icon-192', size: 192, opaque: false },
  { id: 'icon-512', size: 512, opaque: false },
  { id: 'icon-maskable', size: 512, opaque: true },
] as const;
const iconSchema = z.object({ id: z.enum(APP_ICONS.map((icon) => icon.id)) });

export function instanceRoutes(
  deps: ReturnType<typeof instanceUseCases> & {
    requireSession: onRequestAsyncHookHandler;
    /** Cuenta de la instancia, para la pantalla de acceso. */
    handle: () => Promise<string | null>;
    sourceUrl: string | null;
    renderIcon: (logo: Uint8Array, size: number, opaque: boolean) => Promise<Buffer>;
    iconBackground: string;
  },
): FastifyPluginAsync {
  const authenticated = { onRequest: deps.requireSession };

  async function present() {
    const { name, description, logo, maxPostLength } = await deps.get();
    return {
      name,
      description,
      maxPostLength,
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

    // Para instalar la web como aplicación, con el nombre y el logotipo propios.
    app.get('/instance/manifest', async (_request, reply) => {
      const { name, description, logo } = await deps.get();
      const icons = APP_ICONS.map(({ id, size, opaque }) => ({
        src: logo
          ? `/api/instance/icons/${id}?v=${logo.updatedAt.getTime()}`
          : `/${id}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
        purpose: opaque ? 'maskable' : 'any',
      }));
      const manifest = {
        name,
        short_name: name,
        description,
        lang: 'es',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: deps.iconBackground,
        theme_color: deps.iconBackground,
        icons,
      };
      return reply
        .header('cache-control', 'no-cache')
        .type('application/manifest+json')
        .send(JSON.stringify(manifest));
    });

    app.get('/instance/icons/:id', async (request, reply) => {
      const { id } = parseInput(iconSchema, request.params);
      const { logo } = await deps.get();
      const icon = APP_ICONS.find((item) => item.id === id)!;
      if (!logo) return reply.code(404).send({ error: 'not_found' });
      return reply
        .header('cache-control', 'public, max-age=86400')
        .type('image/png')
        .send(await deps.renderIcon(logo.data, icon.size, icon.opaque));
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

    app.get('/instance/bots', authenticated, async () => ({
      hide: (await deps.get()).hideBots,
    }));

    app.put('/instance/bots', authenticated, async (request, reply) => {
      await deps.setHideBots(parseInput(botsSchema, request.body).hide);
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
