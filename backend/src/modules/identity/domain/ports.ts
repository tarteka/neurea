import type { Credentials, Profile, ProfileField } from './account.ts';

/** ¿La página enlaza de vuelta a este perfil con `rel="me"`? */
export type LinkVerifier = (url: string) => Promise<boolean>;

export interface ProfilePublisher {
  profileChanged(): Promise<void>;
}

export interface AccountRepository {
  /** Devuelve false si ya existe una cuenta local. */
  create(username: string, passwordHash: string): Promise<boolean>;
  findCredentials(): Promise<Credentials | null>;
  setPasswordHash(accountId: string, passwordHash: string): Promise<void>;
  findProfile(): Promise<Profile | null>;
  updateProfile(accountId: string, changes: ProfileChanges): Promise<void>;
}

export interface ProfileChanges {
  displayName?: string;
  bio?: string;
  manuallyApprovesFollowers?: boolean;
  fields?: ProfileField[];
}

export interface SessionRepository {
  create(session: {
    tokenHash: string;
    accountId: string;
    expiresAt: Date;
  }): Promise<void>;
  /** Cuenta de una sesión vigente. */
  findAccountId(tokenHash: string, now: Date): Promise<string | null>;
  delete(tokenHash: string): Promise<void>;
  deleteAll(accountId: string): Promise<void>;
  deleteExpired(now: Date): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, storedHash: string): Promise<boolean>;
}

export interface Avatar {
  contentType: string;
  data: Uint8Array<ArrayBuffer>;
  updatedAt: Date;
}

export interface AvatarRepository {
  save(accountId: string, contentType: string, data: Uint8Array): Promise<void>;
  find(): Promise<Avatar | null>;
  delete(accountId: string): Promise<void>;
}

export interface AvatarProcessor {
  /** Valida y recodifica la imagen. Lanza InvalidInputError si no sirve. */
  process(input: Uint8Array): Promise<{ contentType: string; data: Uint8Array }>;
}
