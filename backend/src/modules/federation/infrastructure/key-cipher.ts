import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** AES-256-GCM. `context` liga el cifrado a su fila: no se puede mover a otra. */
export function keyCipher(hexKey: string) {
  const key = Buffer.from(hexKey, 'hex');
  return {
    encrypt(plain: string, context: string): string {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(context));
      const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return [iv, cipher.getAuthTag(), data].map((p) => p.toString('base64')).join('.');
    },
    decrypt(encrypted: string, context: string): string {
      const [iv, tag, data] = encrypted.split('.').map((p) => Buffer.from(p, 'base64'));
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, iv!, { authTagLength: 16 })
          .setAAD(Buffer.from(context))
          .setAuthTag(tag!);
        return Buffer.concat([decipher.update(data!), decipher.final()]).toString('utf8');
      } catch {
        throw new Error(
          'No se pueden descifrar las claves del actor: KEY_ENCRYPTION_KEY no es la original.',
        );
      }
    },
  };
}
