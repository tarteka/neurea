import { InvalidInputError } from '../../../shared/domain/errors.ts';

export { InvalidInputError };

export const MAX_PROFILE_FIELDS = 4;
export const PROFILE_FIELD_MAX_LENGTH = 255;

export interface ProfileField {
  name: string;
  value: string;
  /** Cuándo se comprobó que la página enlazada enlaza de vuelta. */
  verifiedAt: string | null;
}

export interface Profile {
  fields: ProfileField[];
  headerUpdatedAt: Date | null;
  id: string;
  createdAt: Date;
  username: string;
  displayName: string;
  bio: string;
  /** Fecha del avatar actual, o null si no hay. */
  avatarUpdatedAt: Date | null;
  /** Cada seguidor nuevo espera aprobación. */
  manuallyApprovesFollowers: boolean;
  quotePolicy: 'anyone' | 'followers' | 'nobody';
}

export interface Credentials {
  accountId: string;
  username: string;
  passwordHash: string;
}

export const USERNAME_PATTERN = /^[a-z0-9_]{1,30}$/;
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 50;
export const BIO_MAX_LENGTH = 500;

export class AccountAlreadyExistsError extends Error {
  override name = 'AccountAlreadyExistsError';
  constructor() {
    super('Ya existe una cuenta local: esta instancia es de un único usuario.');
  }
}
export class TooManyAttemptsError extends Error {
  override name = 'TooManyAttemptsError';
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super('Demasiados intentos.');
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function assertValidUsername(username: string): void {
  if (!USERNAME_PATTERN.test(username)) {
    throw new InvalidInputError(
      'El usuario admite de 1 a 30 caracteres: a-z, 0-9 y guion bajo.',
      'username_format',
    );
  }
}

export function assertValidPassword(password: string): void {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH) {
    throw new InvalidInputError(
      `La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres; se han recibido ${length}.`,
      'password_length',
      { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH, length },
    );
  }
}
