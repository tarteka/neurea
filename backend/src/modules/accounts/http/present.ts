import type { RemoteAccount } from '../domain/remote-account.ts';

/** Lo que ve el frontend: sin buzones ni datos de entrega. */
export const presentAccount = ({
  id,
  handle,
  displayName,
  bioHtml,
  avatarUrl,
  headerUrl,
  fields,
  url,
}: RemoteAccount) => ({
  id,
  handle,
  displayName,
  bioHtml,
  avatarUrl,
  headerUrl,
  fields,
  url,
});
