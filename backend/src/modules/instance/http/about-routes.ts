import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../../../shared/http/parse.ts';
import type { instanceUseCases } from '../application/settings.ts';

const aboutSchema = z.strictObject({
  about: z.string().max(40_000),
  rules: z.array(z.string().max(2000)).max(100),
  contactEmail: z.union([z.literal(''), z.email().max(254)]),
  showModeration: z.boolean(),
});

/** Quien lleva la instancia: su única cuenta. */
export interface Contact {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  handle: string;
}

export interface ModeratedServer {
  domain: string;
  blocked: boolean;
  silenced: boolean;
  sensitive: boolean;
  rejectMedia: boolean;
  reason: string;
}

export function aboutRoutes(
  deps: Pick<ReturnType<typeof instanceUseCases>, 'get' | 'setAbout'> & {
    requireSession: onRequestAsyncHookHandler;
    version: string;
    sourceUrl: string | null;
    contact: () => Promise<Contact | null>;
    servers: () => Promise<ModeratedServer[]>;
    html: (markdown: string) => Promise<string>;
  },
): FastifyPluginAsync {
  const authenticated = { onRequest: deps.requireSession };

  return async (app) => {
    // Público: es la presentación de la instancia.
    app.get('/about', async () => {
      const settings = await deps.get();
      return {
        version: deps.version,
        sourceUrl: deps.sourceUrl,
        aboutHtml: await deps.html(settings.about),
        rules: settings.rules,
        contactEmail: settings.contactEmail,
        contact: await deps.contact(),
        // Null si no se publican: distinto de no moderar a nadie.
        servers: settings.showModeration ? await deps.servers() : null,
      };
    });

    app.get('/about/settings', authenticated, async () => {
      const { about, rules, contactEmail, showModeration } = await deps.get();
      return { about, rules, contactEmail, showModeration };
    });

    app.put('/about/settings', authenticated, async (request, reply) => {
      await deps.setAbout(parseInput(aboutSchema, request.body));
      return reply.code(204).send();
    });
  };
}
