import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.ts';

const valid = {
  APP_ORIGIN: 'http://localhost:5173',
  KEY_ENCRYPTION_KEY: 'ab'.repeat(32),
  DATABASE_URL: 'postgresql://user:secreto@127.0.0.1:5432/db',
};

describe('loadEnv', () => {
  it('aplica valores por defecto', () => {
    expect(loadEnv(valid)).toMatchObject({ HOST: '127.0.0.1', PORT: 3000 });
  });

  it('exige DATABASE_URL de PostgreSQL', () => {
    expect(() => loadEnv({ ...valid, DATABASE_URL: 'sqlite:db.sqlite' })).toThrow(
      'DATABASE_URL',
    );
  });

  it.each(['https://ejemplo.org/', 'https://ejemplo.org/ruta', 'ftp://ejemplo.org'])(
    'rechaza el origen %s',
    (APP_ORIGIN) => {
      expect(() => loadEnv({ ...valid, APP_ORIGIN })).toThrow('APP_ORIGIN');
    },
  );

  it('exige https en producción', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow('https');
  });

  it('no incluye valores en el mensaje de error', () => {
    let message = '';
    try {
      loadEnv({ ...valid, APP_ORIGIN: 'x' });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('APP_ORIGIN');
    expect(message).not.toContain('secreto');
  });
});
