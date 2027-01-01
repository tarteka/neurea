import { exportJwk, generateCryptoKeyPair, importJwk } from '@fedify/fedify';
import { eq } from 'drizzle-orm';
import type { Database } from '../../../shared/db/client.ts';
import { actorKey } from './federation.schema.ts';
import { keyCipher } from '../../../shared/crypto/key-cipher.ts';

// RSA para las firmas HTTP que entiende todo el fediverso; Ed25519 para pruebas FEP-8b32.
const ALGORITHMS = ['RSASSA-PKCS1-v1_5', 'Ed25519'] as const;

/** Las claves se generan una vez y no cambian nunca. */
export function actorKeyStore(db: Database, encryptionKey: string) {
  const cipher = keyCipher(encryptionKey);
  const read = (accountId: string) =>
    db.select().from(actorKey).where(eq(actorKey.accountId, accountId));

  return {
    async getKeyPairs(accountId: string): Promise<CryptoKeyPair[]> {
      let rows = await read(accountId);
      if (rows.length < ALGORITHMS.length) {
        for (const algorithm of ALGORITHMS) {
          if (rows.some((row) => row.algorithm === algorithm)) continue;
          const pair = await generateCryptoKeyPair(algorithm);
          // Si otra petición se adelanta, gana la suya y se lee abajo.
          await db
            .insert(actorKey)
            .values({
              accountId,
              algorithm,
              publicKey: await exportJwk(pair.publicKey),
              privateKey: cipher.encrypt(
                JSON.stringify(await exportJwk(pair.privateKey)),
                `${accountId}:${algorithm}`,
              ),
            })
            .onConflictDoNothing();
        }
        rows = await read(accountId);
      }
      return Promise.all(
        ALGORITHMS.map(async (algorithm) => {
          const row = rows.find((candidate) => candidate.algorithm === algorithm)!;
          const secret = cipher.decrypt(row.privateKey, `${accountId}:${algorithm}`);
          return {
            publicKey: await importJwk(row.publicKey as JsonWebKey, 'public'),
            privateKey: await importJwk(JSON.parse(secret) as JsonWebKey, 'private'),
          };
        }),
      );
    },
  };
}
