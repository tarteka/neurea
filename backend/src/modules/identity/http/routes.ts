import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { profileUseCases } from '../application/profile.ts';
import { SESSION_TTL_SECONDS, type sessionUseCases } from '../application/sessions.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import { TooManyAttemptsError } from '../domain/account.ts';
import type { SessionGuard } from './session-guard.ts';

export interface IdentityRoutesDependencies {
  sessions: ReturnType<typeof sessionUseCases>;
  profile: ReturnType<typeof profileUseCases>;
  guard: SessionGuard;
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const loginSchema = z.strictObject({
  username: z.string().max(100),
  password: z.string().max(1000),
});
const passwordSchema = z.strictObject({
  currentPassword: z.string().max(1000),
  newPassword: z.string().max(1000),
});
const profileSchema = z.strictObject({
  displayName: z.string().max(1000).optional(),
  bio: z.string().max(5000).optional(),
  manuallyApprovesFollowers: z.boolean().optional(),
  fields: z
    .array(z.strictObject({ name: z.string().max(1000), value: z.string().max(1000) }))
    .max(10)
    .optional(),
});

export function identityRoutes(deps: IdentityRoutesDependencies): FastifyPluginAsync {
  const { sessions, profile, guard } = deps;
  const { cookie, cookieOptions } = guard;
  const authenticated = { onRequest: guard.requireSession };

  return async (app) => {
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof TooManyAttemptsError) {
        return reply
          .code(429)
          .header('retry-after', error.retryAfterSeconds)
          .send({ error: 'too_many_attempts' });
      }
      // El resto lo gestiona la aplicación principal.
      throw error;
    });

    app.post('/session', async (request, reply) => {
      reply.header('cache-control', 'no-store');
      const { username, password } = parseInput(loginSchema, request.body);
      const token = await sessions.login(username, password, request.ip);
      if (!token) return reply.code(401).send({ error: 'invalid_credentials' });
      return reply
        .setCookie(cookie, token, { ...cookieOptions, maxAge: SESSION_TTL_SECONDS })
        .code(204)
        .send();
    });

    app.get('/session', authenticated, async (_request, reply) => {
      reply.header('cache-control', 'no-store');
      return { username: (await profile.getPublic())?.username };
    });

    app.delete('/session', async (request, reply) => {
      const token = request.cookies[cookie];
      if (token) await sessions.logout(token);
      return reply.clearCookie(cookie, cookieOptions).code(204).send();
    });

    app.put('/session/password', authenticated, async (request, reply) => {
      reply.header('cache-control', 'no-store');
      const { currentPassword, newPassword } = parseInput(passwordSchema, request.body);
      const token = await sessions.changePassword(
        currentPassword,
        newPassword,
        request.ip,
      );
      // No es un 401: la sesión sigue siendo válida.
      if (!token) {
        return reply.code(403).send({
          error: 'wrong_password',
          message: 'La contraseña actual no es correcta.',
        });
      }
      return reply
        .setCookie(cookie, token, { ...cookieOptions, maxAge: SESSION_TTL_SECONDS })
        .code(204)
        .send();
    });

    app.get('/profile', authenticated, async (_request, reply) => {
      return (await profile.getPublic()) ?? reply.code(404).send({ error: 'not_found' });
    });

    app.patch('/profile', authenticated, async (request) => {
      const { displayName, bio, manuallyApprovesFollowers, fields } = parseInput(
        profileSchema,
        request.body,
      );
      await profile.update(request.accountId, {
        ...(displayName !== undefined && { displayName }),
        ...(bio !== undefined && { bio }),
        ...(manuallyApprovesFollowers !== undefined && { manuallyApprovesFollowers }),
        // La verificación la decide el caso de uso, no quien envía.
        ...(fields && { fields: fields.map((f) => ({ ...f, verifiedAt: null })) }),
      });
      return profile.getPublic();
    });

    // Avatar y cabecera se sirven, suben y quitan igual.
    const images = [
      {
        name: 'avatar',
        find: () => profile.getAvatar(),
        set: (id: string, input: Uint8Array) => profile.setAvatar(id, input),
        remove: (id: string) => profile.removeAvatar(id),
      },
      {
        name: 'header',
        find: () => profile.getHeader(),
        set: (id: string, input: Uint8Array) => profile.setHeader(id, input),
        remove: (id: string) => profile.removeHeader(id),
      },
    ];

    for (const image of images) {
      app.get(`/${image.name}`, async (request, reply) => {
        const found = await image.find();
        if (!found) return reply.code(404).send({ error: 'not_found' });
        const etag = `"${found.updatedAt.getTime()}"`;
        reply
          .header('etag', etag)
          .header('cache-control', 'public, max-age=300')
          // Es público: otros servidores y sus webs pueden incrustarlo.
          .header('cross-origin-resource-policy', 'cross-origin');
        if (request.headers['if-none-match'] === etag) return reply.code(304).send();
        return reply.type(found.contentType).send(Buffer.from(found.data));
      });
      app.delete(`/profile/${image.name}`, authenticated, async (request, reply) => {
        await image.remove(request.accountId);
        return reply.code(204).send();
      });
    }

    // El cuerpo es la imagen tal cual. Ámbito propio para no aceptar binarios fuera.
    await app.register(async (upload) => {
      upload.removeAllContentTypeParsers();
      upload.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) =>
        done(null, body),
      );
      for (const image of images) {
        upload.put(
          `/profile/${image.name}`,
          { ...authenticated, bodyLimit: MAX_UPLOAD_BYTES },
          async (request) => {
            const input = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
            await image.set(request.accountId, input);
            return profile.getPublic();
          },
        );
      }
    });
  };
}
