import { z } from 'zod';

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine((value) => URL.canParse(value) && new URL(value).origin === value, {
        error: 'debe ser un origen, sin ruta ni barra final (https://ejemplo.org)',
      }),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['debug', 'info', 'warning', 'error']).default('info'),
    DATABASE_URL: postgresUrl,
    // Cifra las claves privadas del actor. Si se pierde, no se pueden recuperar.
    KEY_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, {
      error: 'debe tener 64 caracteres hexadecimales (ejecuta "pnpm run setup")',
    }),
    // Dirección del proxy inverso propio: "loopback", "uniquelocal", IP o CIDR.
    TRUSTED_PROXY: z.string().min(1).optional(),
    // Dónde está el código de esta instancia; la AGPL pide ofrecerlo. Quien lo
    // modifique debe poner aquí el suyo. Vacío: el repositorio original.
    SOURCE_URL: z.preprocess(
      (value) => value || undefined,
      z.url({ protocol: /^https?$/ }).default('https://github.com/tarteka/neurea'),
    ),
  })
  .refine(
    (env) => env.NODE_ENV !== 'production' || env.APP_ORIGIN.startsWith('https://'),
    { path: ['APP_ORIGIN'], error: 'en producción debe usar https' },
  );

export type Env = z.infer<typeof envSchema>;

/** Valida el entorno. El error nombra las variables, nunca sus valores. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Configuración no válida:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
