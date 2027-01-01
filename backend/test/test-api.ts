import { InProcessMessageQueue, MemoryKvStore } from '@fedify/fedify';
import { type ApiOptions, createApi } from '../src/api.ts';
import type { Database } from '../src/shared/db/client.ts';

export const TEST_ENCRYPTION_KEY = 'ab'.repeat(32);

/** API con la federación en memoria, para las pruebas que no van de eso. */
export function createTestApi(db: Database, overrides: Partial<ApiOptions> = {}) {
  return createApi({
    db,
    origin: 'https://social.example',
    kv: new MemoryKvStore(),
    queue: new InProcessMessageQueue(),
    keyEncryptionKey: TEST_ENCRYPTION_KEY,
    // Las pruebas no salen a buscar páginas.
    fetchLinkCard: () => Promise.resolve(null),
    cleanAudioVideo: (input) => Promise.resolve(input),
    ...overrides,
  });
}
