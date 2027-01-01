import { createHash, randomBytes } from 'node:crypto';
import { PASSWORD_MAX_LENGTH } from '../domain/account.ts';
import type {
  AccountRepository,
  PasswordHasher,
  SecretCipher,
  TwoFactorRepository,
} from '../domain/ports.ts';
import { base32Encode, matchTotp } from '../domain/totp.ts';
import type { LoginThrottle } from './login-throttle.ts';

const RECOVERY_CODES = 10;
const context = (accountId: string) => `two-factor:${accountId}`;
/** Se escriben a mano: sin guiones ni espacios y en mayúsculas al comparar. */
const normalize = (code: string) => code.replace(/[\s-]/g, '').toUpperCase();
const hashCode = (code: string) => createHash('sha256').update(code).digest('hex');

function newRecoveryCode(): string {
  const text = base32Encode(randomBytes(7)).slice(0, 10);
  return `${text.slice(0, 5)}-${text.slice(5)}`;
}

export function twoFactorUseCases(deps: {
  accounts: AccountRepository;
  repository: TwoFactorRepository;
  cipher: SecretCipher;
  hasher: PasswordHasher;
  throttle: LoginThrottle;
  /** Intentos de código de la cuenta, vengan de donde vengan. */
  codeThrottle: LoginThrottle;
  now?: () => Date;
}) {
  const { accounts, repository, cipher, hasher, throttle, codeThrottle } = deps;
  const { now = () => new Date() } = deps;

  /** Comprueba un código de la app o de recuperación y lo gasta. */
  async function consume(accountId: string, encryptedSecret: string, input: string) {
    codeThrottle.attempt('code');
    const code = normalize(input);
    const secret = cipher.decrypt(encryptedSecret, context(accountId));
    const step = matchTotp(secret, code, now());
    const valid =
      step === null
        ? await repository.useRecoveryCode(accountId, hashCode(code))
        : await repository.useStep(accountId, step);
    if (valid) codeThrottle.succeeded('code');
    return valid;
  }

  async function verifyPassword(password: string, client: string) {
    throttle.attempt(client);
    const account = await accounts.findCredentials();
    if (!account || password.length > PASSWORD_MAX_LENGTH * 2) return null;
    if (!(await hasher.verify(password, account.passwordHash))) return null;
    return account;
  }

  return {
    async status(accountId: string) {
      const found = await repository.find(accountId);
      return found?.enabled
        ? { enabled: true, recoveryCodesLeft: found.recoveryCodesLeft }
        : { enabled: false, recoveryCodesLeft: 0 };
    },
    /** Segundo paso del acceso. */
    async check(accountId: string, code: string | undefined) {
      const found = await repository.find(accountId);
      if (!found?.enabled) return 'ok';
      if (!code) return 'second_factor_required';
      return (await consume(accountId, found.encryptedSecret, code))
        ? 'ok'
        : 'invalid_code';
    },
    /** Genera un secreto. No se activa hasta confirmar un código. */
    async setup(password: string, client: string) {
      const account = await verifyPassword(password, client);
      if (!account) return 'wrong_password';
      throttle.succeeded(client);
      if ((await repository.find(account.accountId))?.enabled) return 'already_enabled';

      const secret = base32Encode(randomBytes(20));
      const encrypted = cipher.encrypt(secret, context(account.accountId));
      await repository.savePending(account.accountId, encrypted);
      return { secret, username: account.username };
    },
    /** Activa y devuelve los códigos de recuperación, que solo se ven ahora. */
    async enable(accountId: string, code: string) {
      const found = await repository.find(accountId);
      if (!found || found.enabled) return null;
      const secret = cipher.decrypt(found.encryptedSecret, context(accountId));
      const step = matchTotp(secret, normalize(code), now());
      if (step === null) return null;

      const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
      const hashes = codes.map((c) => hashCode(normalize(c)));
      await repository.enable(accountId, step, hashes);
      return codes;
    },
    async disable(password: string, code: string, client: string) {
      const account = await verifyPassword(password, client);
      if (!account) return false;
      const found = await repository.find(account.accountId);
      if (!found?.enabled) return false;
      if (!(await consume(account.accountId, found.encryptedSecret, code))) return false;

      throttle.succeeded(client);
      await repository.delete(account.accountId);
      return true;
    },
    /** Desde la consola del servidor, para quien pierde el móvil y los códigos. */
    async reset() {
      const account = await accounts.findCredentials();
      if (account) await repository.delete(account.accountId);
    },
  };
}

export type SecondFactor = Pick<ReturnType<typeof twoFactorUseCases>, 'check'>;
