/**
 * De lo que ve nuestra web a las entidades de la API de Mastodon. Los nombres de
 * los campos son los suyos.
 */
import type { PageCursor } from '../../../shared/domain/cursor.ts';

/**
 * Los identificadores de publicación llevan delante la fecha: las aplicaciones
 * las ordenan por ellos, y así sirven de cursor sin consultar nada.
 */
export const statusId = ({ createdAt, id }: PageCursor) =>
  `${String(createdAt.getTime()).padStart(13, '0')}${id.replaceAll('-', '')}`;

export function parseStatusId(value: string): PageCursor | null {
  const match =
    /^(\d{13})([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/.exec(
      value,
    );
  if (!match) return null;
  const [, time, ...parts] = match;
  return { createdAt: new Date(Number(time)), id: parts.join('-') };
}

const VISIBILITY: Record<string, string> = { followers: 'private' };

export interface AccountSource {
  id: string;
  username: string;
  /** `usuario` si es propia; `usuario@dominio` si no. */
  acct: string;
  displayName: string;
  noteHtml: string;
  bot?: boolean;
  /** Los que usa en el nombre o los campos, si vienen aparte. */
  emojis?: { shortcode: string; url: string }[];
  url: string;
  uri: string;
  avatarUrl: string | null;
  headerUrl: string | null;
  fields: { name: string; valueHtml: string; verifiedAt?: string | null }[];
  createdAt?: Date;
  locked?: boolean;
  counts?: { followers: number; following: number; statuses: number };
}

export interface Emoji {
  shortcode: string;
  url: string;
  static_url: string;
  visible_in_picker: boolean;
  category?: string;
}

/** Las rutas propias salen de nuestra web: fuera necesitan el dominio. */
export const absolute = (origin: string, url: string) =>
  url.startsWith('/') ? `${origin}${url}` : url;

/** Junta los sacados del HTML con los que vienen aparte, sin repetir. */
function withExtra(found: Emoji[], extra: { shortcode: string; url: string }[] = []) {
  const known = new Set(found.map((emoji) => emoji.shortcode));
  const added = extra.filter((emoji) => !known.has(emoji.shortcode));
  return [
    ...found,
    ...added.map(({ shortcode, url }) => ({
      shortcode,
      url,
      static_url: url,
      visible_in_picker: false,
    })),
  ];
}

/**
 * Las aplicaciones quieren `:nombre:` en el texto y las imágenes aparte, y los
 * enlaces completos.
 */
export function statusHtml(origin: string, html: string) {
  const emojis = new Map<string, Emoji>();
  const content = html
    .replace(/<img class="emoji"[^>]*>/g, (tag) => {
      const alt = /alt="([^"]*)"/.exec(tag)?.[1] ?? '';
      const src = /src="([^"]*)"/.exec(tag)?.[1]?.replaceAll('&amp;', '&');
      const shortcode = /^:([A-Za-z0-9_]+):$/.exec(alt)?.[1];
      if (shortcode && src) {
        const url = absolute(origin, src);
        emojis.set(shortcode, {
          shortcode,
          url,
          static_url: url,
          visible_in_picker: false,
        });
      }
      return alt;
    })
    .replace(/(href|src)="\/(?!\/)/g, `$1="${origin}/`);
  return { content, emojis: [...emojis.values()] };
}

export function account(origin: string, source: AccountSource) {
  const avatar = source.avatarUrl
    ? absolute(origin, source.avatarUrl)
    : `${origin}/avatar.png`;
  const header = source.headerUrl
    ? absolute(origin, source.headerUrl)
    : `${origin}/header.png`;
  const { content: note, emojis } = statusHtml(origin, source.noteHtml);
  return {
    id: source.id,
    username: source.username,
    acct: source.acct,
    display_name: source.displayName,
    note,
    url: source.url,
    uri: source.uri,
    avatar,
    avatar_static: avatar,
    header,
    header_static: header,
    locked: source.locked ?? false,
    bot: source.bot ?? false,
    group: false,
    discoverable: true,
    indexable: false,
    created_at: (source.createdAt ?? new Date(0)).toISOString(),
    last_status_at: null,
    statuses_count: source.counts?.statuses ?? 0,
    followers_count: source.counts?.followers ?? 0,
    following_count: source.counts?.following ?? 0,
    fields: source.fields.map((field) => ({
      name: field.name,
      value: statusHtml(origin, field.valueHtml).content,
      verified_at: field.verifiedAt ?? null,
    })),
    emojis: withExtra(
      [
        ...emojis,
        ...source.fields.flatMap((f) => statusHtml(origin, f.valueHtml).emojis),
      ].filter((e, i, all) => all.findIndex((o) => o.shortcode === e.shortcode) === i),
      source.emojis,
    ),
  };
}

export type Account = ReturnType<typeof account>;

interface MediaView {
  url: string;
  mediaType: string;
  description: string;
  width?: number;
  height?: number;
  id?: string;
}

export function attachment(origin: string, file: MediaView, index: number) {
  const url = absolute(origin, file.url);
  const type = /^(image|video|audio)\//.exec(file.mediaType)?.[1] ?? 'unknown';
  const { width, height } = file;
  return {
    id: file.id ?? String(index),
    type,
    url,
    preview_url: url,
    remote_url: null,
    description: file.description || null,
    blurhash: null,
    meta: width && height ? { original: { width, height, aspect: width / height } } : {},
  };
}

interface PollView {
  options: { name: string; votes: number }[];
  multiple: boolean;
  expiresAt: string | null;
  closed: boolean;
  voters?: number | null;
  ownVotes?: number[] | null;
}

function poll(id: string, view: PollView) {
  return {
    id,
    expires_at: view.expiresAt,
    expired: view.closed,
    multiple: view.multiple,
    votes_count: view.options.reduce((total, option) => total + option.votes, 0),
    voters_count: view.voters ?? null,
    options: view.options.map((option) => ({
      title: option.name,
      votes_count: option.votes,
    })),
    emojis: [],
    voted: Boolean(view.ownVotes?.length),
    own_votes: view.ownVotes ?? [],
  };
}

/** Lo que traen las publicaciones de nuestra web, propias y ajenas. */
export interface PostView {
  contentHtml: string;
  contentWarning: string | null;
  sensitive: boolean;
  visibility: string;
  attachments: MediaView[];
  createdAt: string;
  editedAt?: string | null;
  card: {
    url: string;
    title: string | null;
    description: string | null;
    imageUrl: string | null;
  } | null;
  poll?: PollView | null | undefined;
  /** Los de su servidor, para el aviso de contenido y la encuesta. */
  emojis?: { shortcode: string; url: string }[];
  favourites?: number;
  boosts?: number;
  liked?: boolean;
  boosted?: boolean;
  bookmarked: boolean;
  /** Solo las propias se fijan. */
  pinned?: boolean;
  filtered?: { phrase: string; action: string } | null | undefined;
}

export interface StatusContext {
  id: PageCursor;
  uri: string;
  url: string;
  account: Account;
  tags: string[];
  mentions: { id: string; username: string; acct: string; url: string }[];
  inReplyTo: { id: string; accountId: string } | null;
}

export function status(origin: string, view: PostView, context: StatusContext) {
  const id = statusId(context.id);
  const { content, emojis } = statusHtml(origin, view.contentHtml);
  const media = view.attachments.map((file, i) => attachment(origin, file, i));
  return {
    id,
    uri: context.uri,
    url: context.url,
    created_at: view.createdAt,
    edited_at: view.editedAt ?? null,
    account: context.account,
    content,
    visibility: VISIBILITY[view.visibility] ?? view.visibility,
    sensitive: view.sensitive,
    spoiler_text: view.contentWarning ?? '',
    media_attachments: media,
    mentions: context.mentions,
    tags: context.tags.map((name) => ({
      name,
      url: `${origin}/etiquetas/${encodeURIComponent(name)}`,
    })),
    emojis: withExtra(emojis, view.emojis),
    reblogs_count: view.boosts ?? 0,
    favourites_count: view.favourites ?? 0,
    replies_count: 0,
    in_reply_to_id: context.inReplyTo?.id ?? null,
    in_reply_to_account_id: context.inReplyTo?.accountId ?? null,
    reblog: null,
    quote: null as Quote | null,
    poll: view.poll ? poll(id, view.poll) : null,
    card: view.card && {
      url: view.card.url,
      title: view.card.title ?? '',
      description: view.card.description ?? '',
      type: 'link',
      image: view.card.imageUrl ? absolute(origin, view.card.imageUrl) : null,
      author_name: '',
      author_url: '',
      provider_name: '',
      provider_url: '',
      html: '',
      width: 0,
      height: 0,
      embed_url: '',
      blurhash: null,
    },
    language: null,
    application: null,
    favourited: view.liked ?? false,
    reblogged: view.boosted ?? false,
    bookmarked: view.bookmarked,
    muted: false,
    pinned: view.pinned ?? false,
    filtered: view.filtered
      ? [
          {
            filter: {
              id: view.filtered.phrase,
              title: view.filtered.phrase,
              context: ['home', 'notifications', 'public', 'thread', 'account'],
              filter_action: view.filtered.action === 'hide' ? 'hide' : 'warn',
              expires_at: null,
              keywords: [],
              statuses: [],
            },
            keyword_matches: [view.filtered.phrase],
            status_matches: [],
          },
        ]
      : [],
  };
}

/** Como la API de Mastodon: sin permiso o sin verla, el estado lo dice y no va nada. */
export interface Quote {
  state: 'accepted' | 'pending' | 'rejected' | 'unauthorized';
  quoted_status: Status | null;
}

export type Status = Omit<ReturnType<typeof status>, 'reblog'> & {
  reblog: Status | null;
};

/** Una republicación es una publicación vacía que envuelve a la otra. */
export function reblog(entry: PageCursor, by: Account, inner: Status): Status {
  return {
    ...inner,
    id: statusId(entry),
    created_at: entry.createdAt.toISOString(),
    edited_at: null,
    account: by,
    content: '',
    spoiler_text: '',
    media_attachments: [],
    mentions: [],
    tags: [],
    emojis: [],
    poll: null,
    card: null,
    filtered: inner.filtered,
    reblog: inner,
  };
}
