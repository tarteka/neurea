// Las definiciones de Fedify usan los tipos globales de WebCrypto. En Node solo
// existen bajo `node:crypto`; sin esto quedan como `any` (skipLibCheck lo oculta).
import type { webcrypto } from 'node:crypto';

declare global {
  type CryptoKeyPair = webcrypto.CryptoKeyPair;
  type JsonWebKey = webcrypto.JsonWebKey;
}
