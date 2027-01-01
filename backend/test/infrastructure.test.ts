import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { drizzleInstanceOriginRepository } from '../src/modules/federation/infrastructure/drizzle-instance-origin-repository.ts';
import { createDatabase } from '../src/shared/db/client.ts';
import { runMigrations } from '../src/shared/db/migrate.ts';
import { testDatabaseUrl } from './test-database.ts';

const { client, db } = createDatabase(testDatabaseUrl());
afterAll(() => client.end());

describe('PostgreSQL', () => {
  it('permite volver a aplicar las migraciones', async () => {
    await expect(runMigrations(testDatabaseUrl())).resolves.toBeUndefined();
  });

  it('conserva el primer origen guardado', async () => {
    const repository = drizzleInstanceOriginRepository(db);
    expect(await repository.pin('https://a.example')).toBe('https://a.example');
    expect(await repository.pin('https://b.example')).toBe('https://a.example');
  });

  it('impide una segunda fila de instancia', async () => {
    await expect(
      db.execute(sql`insert into instance (id, origin) values (2, 'x')`),
    ).rejects.toMatchObject({ cause: { constraint_name: 'instance_single_row' } });
  });

  it('está disponible a través de la API', async () => {
    const app = await createApp({
      production: false,
      appOrigin: 'http://localhost:5173',
      checkReadiness: () => db.execute(sql`select 1`),
    });
    expect((await app.inject('/api/health/ready')).statusCode).toBe(200);
    await app.close();
  });
});
