import { withoutEmojiImages } from '../../../shared/html/emojis.ts';
import type { RemoteAccount } from '../domain/remote-account.ts';

/** Lo que ve el frontend: sin buzones ni datos de entrega. */
export const presentAccount = ({
  id,
  handle,
  displayName,
  bot,
  emojis,
  bioHtml,
  avatarUrl,
  headerUrl,
  fields,
  url,
}: RemoteAccount) => ({
  id,
  handle,
  displayName,
  bot,
  emojis,
  bioHtml,
  avatarUrl,
  headerUrl,
  fields,
  url,
});

/** Sin ningún archivo de su servidor: ni imágenes de perfil ni emoticonos. */
export const withoutFiles = (account: ReturnType<typeof presentAccount>) => ({
  ...account,
  avatarUrl: null,
  headerUrl: null,
  emojis: [],
  bioHtml: withoutEmojiImages(account.bioHtml),
  fields: account.fields.map((field) => ({
    ...field,
    valueHtml: withoutEmojiImages(field.valueHtml),
  })),
});
