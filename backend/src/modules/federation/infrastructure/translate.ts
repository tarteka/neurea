/** ActivityStreams → datos del dominio. */
import type { Context } from '@fedify/fedify';
import {
  type Actor,
  Document,
  Emoji,
  Hashtag,
  Link,
  Mention,
  Note,
  PropertyValue,
  PUBLIC_COLLECTION,
} from '@fedify/vocab';
import type { RemoteAttachment } from '../../posts/domain/remote-post.ts';
import type { Visibility } from '../../posts/domain/visibility.ts';
import { htmlToText, sanitizeRemoteHtml } from '../../../shared/html/sanitize.ts';
import type { RemoteAccountData } from '../../accounts/domain/remote-account.ts';
import type { IncomingNote } from '../application/inbound.ts';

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
  return {
    headerUrl: webUrl(image?.url),
    fields,
    actorUri: id.href,
    handle: `${username}@${id.host}`,
    displayName: htmlToText(String(actor.name ?? username)).slice(0, 200),
    bioHtml: sanitizeRemoteHtml(String(actor.summary ?? '').slice(0, 20_000)),
    avatarUrl: webUrl(icon?.url),
    url: webUrl(actor.url) ?? id.href,
    inboxUri: inboxId.href,
    sharedInboxUri: actor.endpoints?.sharedInbox?.href ?? null,
  };
}

const MAX_REMOTE_ATTACHMENTS = 4;

/** Solo las direcciones: los archivos no se descargan. */
async function attachmentsOf(ctx: Context<void>, note: Note) {
  let any = false;
  const found: RemoteAttachment[] = [];
  for await (const item of note.getAttachments({ ...ctx, suppressError: true })) {
    any = true;
    if (!(item instanceof Document)) continue;
    const url = webUrl(item.url instanceof Link ? item.url.href : item.url);
    if (!url) continue;
    found.push({
      url,
      mediaType: String(item.mediaType ?? '').slice(0, 100),
      description: htmlToText(String(item.name ?? '')).slice(0, 1500),
    });
    if (found.length === MAX_REMOTE_ATTACHMENTS) break;
  }
  return { hasAttachments: any, attachments: found };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** La publicación propia a la que responde, si es el caso. */
function ownReplyTarget(ctx: Context<void>, note: Note, us: string): string | null {
  const reply = ctx.parseUri(note.replyTargetId);
  if (reply?.type !== 'object' || `${reply.values['identifier']}` !== us) return null;
  const id = `${reply.values['id']}`;
  return UUID.test(id) ? id : null;
}

async function mentions(ctx: Context<void>, note: Note, us: string) {
  const ourUri = ctx.getActorUri(us).href;
  for await (const tag of note.getTags({ ...ctx, suppressError: true })) {
    if (tag instanceof Mention && tag.href?.href === ourUri) return true;
  }
  return false;
}

async function hashtags(ctx: Context<void>, note: Note) {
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

async function customEmojis(ctx: Context<void>, note: Note) {
  const found: { shortcode: string; url: string }[] = [];
  for await (const tag of note.getTags({ ...ctx, suppressError: true })) {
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
function visibilityOf(note: Note): Visibility {
  const to = note.toIds.map((uri) => uri.href);
  const cc = note.ccIds.map((uri) => uri.href);
  if (to.includes(PUBLIC_COLLECTION.href)) return 'public';
  if (cc.includes(PUBLIC_COLLECTION.href)) return 'unlisted';
  const followers = [...to, ...cc].some((uri) => uri.endsWith('/followers'));
  return followers ? 'followers' : 'direct';
}

export async function toIncomingNote(
  ctx: Context<void>,
  note: Note,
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
    tags: await hashtags(ctx, note),
    emojis: await customEmojis(ctx, note),
    mentionsUs:
      localId !== null &&
      (replyToPostId !== null || (await mentions(ctx, note, localId))),
  };
}
