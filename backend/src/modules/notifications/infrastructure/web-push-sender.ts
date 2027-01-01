import { generateRequestDetails, generateVAPIDKeys } from 'web-push';
import { keyCipher } from '../../../shared/crypto/key-cipher.ts';
import type { Database } from '../../../shared/db/client.ts';
import { safePost } from '../../../shared/net/safe-post.ts';
import type { PushSender } from '../domain/push.ts';
import { pushKey } from './notifications.schema.ts';

const CONTEXT = 'web-push';

/** Web Push (RFC 8030), cifrado (RFC 8291) y firmado con VAPID (RFC 8292). */
export function webPushSender(options: {
  db: Database;
  encryptionKey: string;
  /** Identifica a la instancia ante el servicio de avisos del navegador. */
  origin: string;
  /** Solo pruebas. */
  allowPrivateAddress?: boolean;
}): PushSender {
  const { db } = options;
  const cipher = keyCipher(options.encryptionKey);
  const subject = options.origin.replace(/^http:/, 'https:');

  /** El par de la instancia se crea la primera vez y no cambia. */
  async function keys() {
    let [row] = await db.select().from(pushKey);
    if (!row) {
      const pair = generateVAPIDKeys();
      await db
        .insert(pushKey)
        .values({
          publicKey: pair.publicKey,
          privateKey: cipher.encrypt(pair.privateKey, CONTEXT),
        })
        .onConflictDoNothing();
      [row] = await db.select().from(pushKey);
    }
    return {
      publicKey: row!.publicKey,
      privateKey: cipher.decrypt(row!.privateKey, CONTEXT),
    };
  }

  return {
    publicKey: async () => (await keys()).publicKey,
    async send({ endpoint, p256dh, auth, legacy = false }, payload) {
      let request;
      try {
        request = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, payload, {
          TTL: 86_400,
          contentEncoding: legacy ? 'aesgcm' : 'aes128gcm',
          vapidDetails: { subject, ...(await keys()) },
        });
      } catch {
        // Claves del navegador que no valen: no servirá nunca.
        return 'gone';
      }
      const status = await safePost(endpoint, request.headers, request.body!, options);
      if (status === 404 || status === 410) return 'gone';
      return status !== null && status < 300 ? 'sent' : 'failed';
    },
  };
}
