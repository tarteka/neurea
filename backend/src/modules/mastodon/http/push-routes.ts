/** `/api/v1/push/subscription`, una por token. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import type { AppPush } from '../application/app-push.ts';
import { type AppSubscription, PUSH_POLICIES, PUSH_TYPES } from '../domain/push.ts';
import type { BearerAuth } from './auth.ts';

/** En un formulario llega como `data[alerts][mention]`. */
export function nested(body: unknown): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries((body ?? {}) as Record<string, unknown>)) {
    const path = key.replaceAll(']', '').split('[');
    if (path.some((part) => part === '__proto__')) continue;
    let node = result;
    for (const part of path.slice(0, -1)) {
      if (!Object.hasOwn(node, part) || typeof node[part] !== 'object' || !node[part]) {
        node[part] = {};
      }
      node = node[part] as Record<string, unknown>;
    }
    node[path.at(-1)!] = value;
  }
  return result;
}

/** Las claves, en base64 de cualquiera de las dos formas. */
const key = z
  .string()
  .regex(/^[A-Za-z0-9+/_-]{10,200}={0,2}$/)
  .transform((value) => Buffer.from(value, 'base64').toString('base64url'));
const flag = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');
const data = z
  .object({
    alerts: z.record(z.string(), flag).optional(),
    policy: z.enum(PUSH_POLICIES).optional(),
  })
  .optional();
const createSchema = z.object({
  subscription: z.object({
    // Que sea pública y con HTTPS se comprueba al enviar.
    endpoint: z.url({ protocol: /^https?$/ }).max(2000),
    keys: z.object({ p256dh: key, auth: key }),
    standard: flag.optional(),
  }),
  data,
});
const updateSchema = z.object({ data, policy: z.enum(PUSH_POLICIES).optional() });

const alertsOf = (wanted: Record<string, boolean> = {}) =>
  PUSH_TYPES.filter((type) => wanted[type]);

export function pushRoutes(
  app: FastifyInstance,
  deps: { auth: BearerAuth; push: AppPush },
) {
  const { auth, push } = deps;
  const options = { onRequest: auth.requires('push') };
  const path = '/api/v1/push/subscription';

  const view = async ({ endpoint, standard, alerts, policy }: AppSubscription) => ({
    id: 1,
    endpoint,
    standard,
    policy,
    server_key: await push.publicKey(),
    alerts: Object.fromEntries(PUSH_TYPES.map((t) => [t, alerts.includes(t)])),
  });

  async function current(request: FastifyRequest) {
    const found = await push.find(auth.tokenHash(request));
    if (!found) throw new NotFoundError('No hay suscripción.');
    return found;
  }

  app.post(path, options, async (request) => {
    const input = parseInput(createSchema, nested(request.body));
    const { endpoint, keys, standard = false } = input.subscription;
    // 65 bytes la clave pública y 16 el secreto: otra cosa no cifra.
    if (
      Buffer.from(keys.p256dh, 'base64url').length !== 65 ||
      Buffer.from(keys.auth, 'base64url').length !== 16
    ) {
      throw new InvalidInputError('Las claves no son válidas.', 'push_keys');
    }
    const subscription: AppSubscription = {
      tokenHash: auth.tokenHash(request),
      endpoint,
      ...keys,
      standard,
      alerts: alertsOf(input.data?.alerts),
      policy: input.data?.policy ?? 'all',
    };
    await push.save(subscription);
    return view(subscription);
  });

  app.get(path, options, async (request) => view(await current(request)));

  app.put(path, options, async (request) => {
    const found = await current(request);
    const input = parseInput(updateSchema, nested(request.body));
    const subscription = {
      ...found,
      ...(input.data?.alerts && { alerts: alertsOf(input.data.alerts) }),
      policy: input.data?.policy ?? input.policy ?? found.policy,
    };
    await push.save(subscription);
    return view(subscription);
  });

  app.delete(path, options, async (request) => {
    await push.remove(auth.tokenHash(request));
    return {};
  });
}
