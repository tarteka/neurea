import type { RemoteAccount } from '../../accounts/domain/remote-account.ts';

/** Cuenta remota que seguimos, o que hemos pedido seguir. */
export interface Following {
  accountId: string;
  /** IRI de nuestra actividad Follow, para reconocer la respuesta. */
  followUri: string;
  state: 'pending' | 'accepted';
}

export interface FollowingRepository {
  /** No hace nada si ya existe. Devuelve false en ese caso. */
  add(accountId: string, followUri: string): Promise<boolean>;
  find(accountId: string): Promise<Following | null>;
  accept(accountId: string, followUri: string): Promise<void>;
  remove(accountId: string): Promise<void>;
  list(): Promise<Following[]>;
}

export interface FollowPublisher {
  createFollowUri(): Promise<string>;
  follow(account: RemoteAccount, followUri: string): Promise<void>;
  unfollow(account: RemoteAccount, followUri: string): Promise<void>;
}
