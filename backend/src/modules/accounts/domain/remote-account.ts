/** Cuenta de otro servidor que conocemos. */
export interface RemoteAccount {
  id: string;
  actorUri: string;
  /** usuario@dominio */
  handle: string;
  displayName: string;
  /** Su servidor la anuncia como automática. */
  bot: boolean;
  /** Los propios de su servidor que usa en el perfil. */
  emojis: { shortcode: string; url: string }[];
  /** HTML ya saneado. */
  bioHtml: string;
  avatarUrl: string | null;
  headerUrl: string | null;
  /** Valores en HTML ya saneado. */
  fields: { name: string; valueHtml: string }[];
  url: string;
  inboxUri: string;
  sharedInboxUri: string | null;
}

export type RemoteAccountData = Omit<RemoteAccount, 'id'>;

export interface RemoteAccountRepository {
  upsert(data: RemoteAccountData): Promise<RemoteAccount>;
  findById(id: string): Promise<RemoteAccount | null>;
  findByActorUri(actorUri: string): Promise<RemoteAccount | null>;
  findByActorUris(actorUris: string[]): Promise<RemoteAccount[]>;
  findByIds(ids: string[]): Promise<RemoteAccount[]>;
  /** Sin distinguir mayúsculas. */
  findByHandle(handle: string): Promise<RemoteAccount | null>;
  /** Por parte del nombre o de `usuario@dominio`. */
  search(text: string, limit: number): Promise<RemoteAccount[]>;
  listActorUris(): Promise<{ id: string; actorUri: string }[]>;
  listBotIds(): Promise<string[]>;
  /** Elimina también lo que colgaba de la cuenta. */
  remove(actorUri: string): Promise<void>;
}

export type SearchQuery = { handle: string } | { url: URL };

/** Consulta otros servidores. */
export interface RemoteDirectory {
  lookup(query: SearchQuery): Promise<RemoteAccountData | null>;
}
