import { afterAll, describe, expect, it } from 'vitest';
import { createApp, MAX_BODY_BYTES } from './app.ts';

const appOrigin = 'http://localhost:5173';
const testRoutes = () =>
  createApp({
    production: false,
    appOrigin,
    checkReadiness: () => Promise.resolve(),
    trustProxy: 'loopback',
    apiRoutes: async (api) => {
      api.post('/echo', async (request) => ({ ip: request.ip }));
      api.get('/boom', async () => {
        throw new Error('detalle interno');
      });
    },
  });
const app = await testRoutes();
afterAll(() => app.close());

describe('createApp', () => {
  it('responde a la comprobación de vida con cabeceras de seguridad', async () => {
    const response = await app.inject('/api/health/live');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-security-policy']).toContain("'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeUndefined();
  });

  it('devuelve 503 sin detalles si la base de datos falla', async () => {
    const broken = await createApp({
      production: true,
      appOrigin,
      checkReadiness: () => Promise.reject(new Error('contraseña incorrecta')),
    });
    const response = await broken.inject('/api/health/ready');
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'unavailable' });
    expect(response.headers['strict-transport-security']).toBeDefined();
    await broken.close();
  });

  it('rechaza cuerpos demasiado grandes', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/echo',
      headers: { origin: appOrigin, 'content-type': 'application/json' },
      payload: `"${'a'.repeat(MAX_BODY_BYTES)}"`,
    });
    expect(response.statusCode).toBe(413);
  });

  it.each([undefined, 'https://atacante.example', 'null'])(
    'rechaza modificaciones con Origin %s',
    async (origin) => {
      for (const url of ['/api/echo', '/%61pi/echo']) {
        const response = await app.inject({
          method: 'POST',
          url,
          headers: origin ? { origin } : {},
        });
        expect(response.statusCode).toBe(403);
      }
    },
  );

  it('toma del proxy solo la última dirección de X-Forwarded-For', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/echo',
      headers: { origin: appOrigin, 'x-forwarded-for': '6.6.6.6, 203.0.113.7' },
    });
    expect(response.json()).toEqual({ ip: '203.0.113.7' });
  });

  it('ignora X-Forwarded-For si no llega desde el proxy', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/echo',
      remoteAddress: '198.51.100.9',
      headers: { origin: appOrigin, 'x-forwarded-for': '203.0.113.7' },
    });
    expect(response.json()).toEqual({ ip: '198.51.100.9' });
  });

  it('no revela los errores internos', async () => {
    const response = await app.inject('/api/boom');
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: 'internal_error' });
  });

  it('devuelve 404 en JSON', async () => {
    const response = await app.inject('/no-existe');
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'not_found' });
  });
});
