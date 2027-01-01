export const LIST_TITLE_MAX_LENGTH = 50;
export const MAX_LISTS = 30;

export interface AccountList {
  id: string;
  title: string;
}

export interface ListRepository {
  all(): Promise<AccountList[]>;
  find(id: string): Promise<AccountList | null>;
  create(title: string): Promise<AccountList>;
  remove(id: string): Promise<void>;
  rename(id: string, title: string): Promise<void>;
  memberIds(id: string): Promise<string[]>;
  addMember(id: string, accountId: string): Promise<void>;
  removeMember(id: string, accountId: string): Promise<void>;
}
