import { withRemoteEmojis } from '../../../shared/html/emojis.ts';
/** ActivityStreams → datos del dominio. */
import type { Context } from '@fedify/fedify';
import {
  type Actor,
  Audio,
  Document,
  Emoji,
  Hashtag,
  Image,
  Link,
  Mention,
  Note,
  PropertyValue,
  PUBLIC_COLLECTION,
  Question,
  Application,
  Service,
  Video,
} from '@fedify/vocab';
import type { RemotePoll } from '../../posts/domain/poll.ts';
import type { RemoteAttachment } from '../../posts/domain/remote-post.ts';
import type { Visibility } from '../../posts/domain/visibility.ts';
import { htmlToText, sanitizeRemoteHtml } from '../../../shared/html/sanitize.ts';
import type { RemoteAccountData } from '../../accounts/domain/remote-account.ts';
import type { IncomingNote } from '../application/inbound.ts';

/** Lo que se puede leer como publicación: un texto o una encuesta. */
export type Published = Note | Question;
export const isPublished = (object: unknown): object is Published =>
  object instanceof Note || object instanceof Question;

const MAX_REMOTE_OPTIONS = 20;

async function pollOf(ctx: Context<void>, object: Published): Promise<RemotePoll | null> {
  if (!(object instanceof Question)) return null;
  const options: RemotePoll['options'] = [];
  let multiple = false;
  const read = async (found: AsyncIterable<unknown>) => {
    for await (const option of found) {
      if (options.length === MAX_REMOTE_OPTIONS) break;
      if (!(option instanceof Note) || !option.name) continue;
      const replies = await option.getReplies({ ...ctx, suppressError: true });
      options.push({
        name: htmlToText(String(option.name)).slice(0, 200),
        votes: Math.max(0, replies?.totalItems ?? 0),
      });
    }
  };
  const loading = { ...ctx, suppressError: true };
  await read(object.getExclusiveOptions(loading));
  if (!options.length) {
    await read(object.getInclusiveOptions(loading));
    multiple = options.length > 0;
  }
  if (!options.length) return null;
  const ends = object.endTime;
  return {
    options,
    multiple,
    expiresAt: ends ? new Date(ends.epochMilliseconds).toISOString() : null,
    closed: object.closed !== null && object.closed !== false,
    voters: object.voters ?? null,
  };
}

const webUrl = (value: unknown): string | null => {
  const href = value instanceof URL ? value.href : null;
  return href && /^https?:\/\//i.test(href) ? href : null;
};

export async function toAccountData(
  ctx: Context<void>,
  actor: Actor,
): Promise<RemoteAccountData | null> {
  const { id, inboxId, preferredUsername } = actor;
  if (!id || !inboxId || !preferredUsername) return null;
  const username = String(preferredUsername).slice(0, 100);
  const icon = await actor.getIcon(ctx).catch(() => null);
  const image = await actor.getImage(ctx).catch(() => null);
  const fields: RemoteAccountData['fields'] = [];
  for await (const item of actor.getAttachments({ ...ctx, suppressError: true })) {
    if (!(item instanceof PropertyValue)) continue;
    fields.push({
      name: htmlToText(String(item.name ?? '')).slice(0, 255),
      valueHtml: sanitizeRemoteHtml(String(item.value ?? '').slice(0, 2000)),
    });
    if (fields.length === 8) break;
  }
  const emojis = await customEmojis(ctx, actor);
  for (const field of fields) {
    field.valueHtml = withRemoteEmojis(field.valueHtml, emojis);
  }
  return {
    // Como en Mastodon: un actor de servicio o de aplicación es un bot.
    bot: actor instanceof Service || actor instanceof Application,
    emojis,
    headerUrl: webUrl(image?.url),
    fields,
    actorUri: id.href,
    handle: `${username}@${id.host}`,
    displayName: htmlToText(String(actor.name ?? username)).slice(0, 200),
    bioHtml: withRemoteEmojis(
      sanitizeRemoteHtml(String(actor.summary ?? '').slice(0, 20_000)),
      emojis,
    ),
    avatarUrl: webUrl(icon?.url),
    url: webUrl(actor.url) ?? id.href,
    inboxUri: inboxId.href,
    sharedInboxUri: actor.endpoints?.sharedInbox?.href ?? null,
  };
}

const MAX_REMOTE_ATTACHMENTS = 4;

/**
 * Hay quien no declara el formato (el puente de Bluesky): lo dice la clase. El navegador
 * reconoce el archivo por su contenido, así que basta con acertar la familia.
 */
const impliedType = (item: Document) =>
  item instanceof Image
    ? 'image/jpeg'
    : item instanceof Video
      ? 'video/mp4'
      : item instanceof Audio
        ? 'audio/mpeg'
        : '';

/** Solo las direcciones: los archivos no se descargan. */
async function attachmentsOf(ctx: Context<void>, note: Published) {
  let any = false;
  const found: RemoteAttachment[] = [];
  for await (const item of note.getAttachments({ ...ctx, suppressError: true })) {
    // Solo cuentan los archivos: algunos servidores adjuntan además el enlace del texto.
    if (!(item instanceof Document)) continue;
    any = true;
    const url = webUrl(item.url instanceof Link ? item.url.href : item.url);
    if (!url) continue;
    found.push({
      url,
      mediaType: String(item.mediaType ?? impliedType(item)).slice(0, 100),
      description: htmlToText(String(item.name ?? '')).slice(0, 1500),
    });
    if (found.length === MAX_REMOTE_ATTACHMENTS) break;
  }
  return { hasAttachments: any, attachments: found };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** La publicación propia a la que responde, si es el caso. */
function ownReplyTarget(ctx: Context<void>, note: Published, us: string): string | null {
  const reply = ctx.parseUri(note.replyTargetId);
  if (reply?.type !== 'object' || `${reply.values['identifier']}` !== us) return null;
  const id = `${reply.values['id']}`;
  return UUID.test(id) ? id : null;
}

/** Con el dominio, aunque su servidor lo escriba sin él. */
async function mentioned(ctx: Context<void>, note: Published) {
  const found = new Map<string, { handle: string; actorUri: string; url: string }>();
  for await (const tag of note.getTags({ ...ctx, suppressError: true })) {
    if (!(tag instanceof Mention) || !webUrl(tag.href)) continue;
    const name = String(tag.name ?? '').replace(/^@/, '');
    const handle = name.includes('@') ? name : `${name}@${tag.href!.host}`;
    if (!/^[\p{L}\p{N}_.-]+@[\p{L}\p{N}.:-]+$/u.test(handle) || handle.length > 300)
      continue;
    const actorUri = tag.href!.href;
    found.set(actorUri, { handle, actorUri, url: actorUri });
    if (found.size === 20) break;
  }
  return [...found.values()];
}

async function mentions(ctx: Context<void>, note: Published, us: string) {
  const ourUri = ctx.getActorUri(us).href;
  for await (const tag of note.getTags({ ...ctx, suppressError: true })) {
    if (tag instanceof Mention && tag.href?.href === ourUri) return true;
  }
  return false;
}

async function hashtags(ctx: Context<void>, note: Published) {
  const found = new Set<string>();
  for await (const tag of note.getTags({ ...ctx, suppressError: true })) {
    if (!(tag instanceof Hashtag)) continue;
    const name = String(tag.name ?? '')
      .replace(/^#/, '')
      .normalize('NFC')
      .toLowerCase();
    if (name && name.length <= 100) found.add(name);
    if (found.size === 20) break;
  }
  return [...found];
}

async function customEmojis(ctx: Context<void>, object: Published | Actor) {
  const found: { shortcode: string; url: string }[] = [];
  for await (const tag of object.getTags({ ...ctx, suppressError: true })) {
    if (!(tag instanceof Emoji)) continue;
    const shortcode = String(tag.name ?? '').replace(/^:|:$/g, '');
    const icon = await tag.getIcon({ ...ctx, suppressError: true });
    const url = webUrl(icon?.url ?? null);
    if (url && /^[A-Za-z0-9_]{2,32}$/.test(shortcode)) found.push({ shortcode, url });
    if (found.length === 50) break;
  }
  return found;
}

/** Según a quién va dirigida, con las convenciones de Mastodon. */
function visibilityOf(note: Published): Visibility {
  const to = note.toIds.map((uri) => uri.href);
  const cc = note.ccIds.map((uri) => uri.href);
  if (to.includes(PUBLIC_COLLECTION.href)) return 'public';
  if (cc.includes(PUBLIC_COLLECTION.href)) return 'unlisted';
  const followers = [...to, ...cc].some((uri) => uri.endsWith('/followers'));
  return followers ? 'followers' : 'direct';
}

/**
 * Lo que cita. El formato de Mastodon («quote», FEP-044f) exige permiso; los
 * antiguos («quoteUrl», «_misskey_quote») no lo tienen.
 */
function quoteOf(note: Published): IncomingNote['quote'] {
  const uri = note.quoteId ?? note.quoteUrl;
  return uri
    ? {
        uri: uri.href,
        authorizationUri: note.quoteAuthorizationId?.href ?? null,
        legacy: note.quoteId === null,
      }
    : null;
}

export async function toIncomingNote(
  ctx: Context<void>,
  note: Published,
  localId: string | null,
): Promise<IncomingNote | null> {
  if (!note.id) return null;
  const audience = [...note.toIds, ...note.ccIds].map((uri) => uri.href);
  const replyToPostId = localId ? ownReplyTarget(ctx, note, localId) : null;
  const summary = htmlToText(String(note.summary ?? '')).slice(0, 500);
  return {
    uri: note.id.href,
    attributedTo: note.attributionId?.href ?? null,
    contentHtml: String(note.content ?? ''),
    // Sin aviso, «sensible» solo afecta a los adjuntos: el texto se ve.
    contentWarning: summary || null,
    sensitive: note.sensitive ?? false,
    url: webUrl(note.url),
    published: note.published ? new Date(note.published.epochMilliseconds) : null,
    visibility: visibilityOf(note),
    addressedToUs: localId !== null && audience.includes(ctx.getActorUri(localId).href),
    ...(await attachmentsOf(ctx, note)),
    replyToPostId,
    inReplyToUri: note.replyTargetId?.href ?? null,
    poll: await pollOf(ctx, note),
    // Como en Mastodon: un voto es una nota con nombre y sin texto.
    voteFor:
      note instanceof Note && note.name && !note.content && replyToPostId
        ? htmlToText(String(note.name))
        : null,
    quote: quoteOf(note),
    tags: await hashtags(ctx, note),
    emojis: await customEmojis(ctx, note),
    mentions: await mentioned(ctx, note),
    mentionsUs:
      localId !== null &&
      (replyToPostId !== null || (await mentions(ctx, note, localId))),
  };
}
