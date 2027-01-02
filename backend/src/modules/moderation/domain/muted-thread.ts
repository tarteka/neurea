export interface MutedThreadRepository {
  add(uri: string): Promise<void>;
  remove(uris: string[]): Promise<void>;
  includesAny(uris: string[]): Promise<boolean>;
}
