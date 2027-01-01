import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { PasswordHasher } from '../domain/ports.ts';

const derive = promisify(argon2);

// Mínimo recomendado por OWASP para argon2id.
const PARAMS = { memory: 19_456, passes: 2, parallelism: 1 };
const PHC =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const base64 = (data: Buffer) => data.toString('base64').replaceAll('=', '');

const key = (password: string, nonce: Buffer, tagLength: number, params: typeof PARAMS) =>
  derive('argon2id', {
    message: password.normalize('NFC'),
    nonce,
    tagLength,
    ...params,
  });

/** Guarda los parámetros junto al hash (formato PHC), para poder subirlos después. */
export const argon2Hasher: PasswordHasher = {
  async hash(password) {
    const nonce = randomBytes(16);
    const tag = await key(password, nonce, 32, PARAMS);
    const { memory, passes, parallelism } = PARAMS;
    return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${base64(nonce)}$${base64(tag)}`;
  },
  async verify(password, storedHash) {
    const match = PHC.exec(storedHash);
    if (!match) return false;
    const [, memory, passes, parallelism, nonce = '', tag = ''] = match;
    const expected = Buffer.from(tag, 'base64');
    const actual = await key(password, Buffer.from(nonce, 'base64'), expected.length, {
      memory: Number(memory),
      passes: Number(passes),
      parallelism: Number(parallelism),
    });
    return timingSafeEqual(actual, expected);
  },
};
