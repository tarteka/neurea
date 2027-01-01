import { describe, expect, it } from 'vitest';
import {
  InstanceOriginMismatchError,
  type InstanceOriginRepository,
} from '../domain/instance-origin.ts';
import { ensureInstanceOrigin } from './ensure-instance-origin.ts';

function inMemoryRepository(): InstanceOriginRepository {
  let stored: string | undefined;
  return { pin: (origin) => Promise.resolve((stored ??= origin)) };
}

describe('ensureInstanceOrigin', () => {
  it('acepta el mismo origen en arranques sucesivos', async () => {
    const repository = inMemoryRepository();
    await ensureInstanceOrigin(repository, 'https://a.example');
    await expect(
      ensureInstanceOrigin(repository, 'https://a.example'),
    ).resolves.toBeUndefined();
  });

  it('rechaza un cambio de origen', async () => {
    const repository = inMemoryRepository();
    await ensureInstanceOrigin(repository, 'https://a.example');
    await expect(ensureInstanceOrigin(repository, 'https://b.example')).rejects.toThrow(
      InstanceOriginMismatchError,
    );
  });
});
