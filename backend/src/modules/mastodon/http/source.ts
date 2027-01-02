/** Reúne de los demás módulos lo que pide la API de Mastodon. */
import { decodeCursor } from '../../../shared/domain/cursor.ts';
import { usedShortcodes } from '../../../shared/html/emojis.ts';
import { NotFoundError } from '../../../shared/domain/errors.ts';
import { postHtml } from '../../../shared/html/render.ts';
import type { RemoteAccountRepository } from '../../accounts/domain/remote-account.ts';
import { presentAccount, withoutFiles } from '../../accounts/http/present.ts';
import { textToHtml } from '../../federation/domain/html.ts';
import type {
  Notification,
  NotificationRepository,
} from '../../notifications/domain/notification.ts';
import type { Profile } from '../../identity/domain/account.ts';
import { type CustomEmoji, emojiPath } from '../../instance/domain/emoji.ts';
import type { InstanceSettings } from '../../instance/domain/settings.ts';
import type { Post, PostRepository } from '../../posts/domain/post.ts';
import type { RemotePost, RemotePostRepository } from '../../posts/domain/remote-post.ts';
import type { Mention } from '../../posts/domain/mention.ts';
import type { AccountList } from '../../relationships/domain/list.ts';
import type { FollowerRepository } from '../../relationships/domain/follower.ts';
import type { FollowingRepository } from '../../relationships/domain/following.ts';
import type { ClientSource, Entry, Timeline } from './client-routes.ts';
import {
  absolute,
  account,
  type Account,
  parseStatusId,
  type PostView,
  reblog,
  type Quote,
  type Status,
  statusId,
  status,
  type Emoji,
} from './entities.ts';

type RemoteAuthor = ReturnType<typeof presentAccount>;

type RemoteQuoteView =
  { state: 'accepted'; post: { postId: string } } | { state: 'hidden' };

/** Lo que cita una publicación propia, y en qué quedó el permiso. */
interface OwnQuoteView {
  state: 'pending' | 'accepted' | 'rejected';
  post: { postId: string } | null;
}

/** Las vistas que ya prepara nuestra web, con lo que distingue a cada una. */
type View = PostView &
  (
    | { kind: 'local'; id: string; quote?: OwnQuoteView | null }
    | {
        kind: 'remote';
        id: string;
        postId: string;
        quote?: RemoteQuoteView | null;
        url: string;
        author?: RemoteAuthor | undefined;
        boostedBy?: RemoteAuthor | undefined;
      }
  );

export interface MastodonSourceDependencies {
  origin: string;
  settings(): Promise<
    Pick<
      InstanceSettings,
      'name' | 'description' | 'contactEmail' | 'rules' | 'maxPostLength' | 'logo'
    >
  >;
  profile(): Promise<Profile | null>;
  accounts: RemoteAccountRepository;
  posts: Pick<PostRepository, 'findById' | 'count'>;
  remotePosts: Pick<RemotePostRepository, 'findById' | 'findByIds' | 'findByUri'>;
  followers: FollowerRepository;
  following: FollowingRepository;
  notifications: Pick<NotificationRepository, 'list'>;
  isBlocked(actorUri: string): Promise<boolean>;
  mutes(accountId: string): Promise<boolean>;
  /** Las publicaciones fijadas en el perfil propio. */
  pinned(): Promise<Post[]>;
  rejectsMedia(actorUri: string): Promise<boolean>;
  hiddenAccountIds(): Promise<string[]>;
  emojis(): Promise<CustomEmoji[]>;
  lists(): Promise<AccountList[]>;
  presentLocal(posts: Post[]): Promise<object[]>;
  presentRemote(
    refs: { post: RemotePost; entryId: string }[],
  ): Promise<(ref: { post: RemotePost; entryId: string }) => object>;
  timelines: Pick<
    ClientSource,
    'home' | 'local' | 'federated' | 'messages' | 'tag' | 'accountTimeline'
  > & { list(id: string): Promise<Timeline> };
  conversation(id: string): Promise<{
    items: { depth: number; id: string; post: object | null }[];
  }>;
}

export function mastodonSource(deps: MastodonSourceDependencies): ClientSource {
  const { origin, accounts, posts, remotePosts } = deps;
  const host = new URL(origin).host;

  const emojiView = (emoji: CustomEmoji, inPicker: boolean) => {
    const url = absolute(origin, emojiPath(emoji));
    return {
      shortcode: emoji.shortcode,
      url,
      static_url: url,
      visible_in_picker: inPicker,
      ...(emoji.category && { category: emoji.category }),
    };
  };

  /** Añade los emoticonos propios escritos en textos que van sin imagen. */
  async function withEmojis(present: Emoji[], texts: string[]): Promise<Emoji[]> {
    const codes = usedShortcodes(...texts);
    for (const { shortcode } of present) codes.delete(shortcode);
    if (!codes.size) return present;
    const wanted = (await deps.emojis()).filter((e) => codes.has(e.shortcode));
    return [...present, ...wanted.map((e) => emojiView(e, false))];
  }

  async function owner(): Promise<Account | null> {
    const profile = await deps.profile();
    if (!profile) return null;
    const { id, username, avatarUpdatedAt, headerUpdatedAt } = profile;
    const accepted = (await deps.following.list()).filter((f) => f.state === 'accepted');
    const shown = account(origin, {
      id,
      username,
      acct: username,
      displayName: profile.displayName || username,
      noteHtml: textToHtml(profile.bio),
      url: `${origin}/@${username}`,
      uri: `${origin}/users/${id}`,
      avatarUrl: avatarUpdatedAt && `/api/avatar?v=${avatarUpdatedAt.getTime()}`,
      headerUrl: headerUpdatedAt && `/api/header?v=${headerUpdatedAt.getTime()}`,
      fields: profile.fields.map((field) => ({
        name: field.name,
        valueHtml: postHtml(field.value, 'plain', {}),
        verifiedAt: field.verifiedAt,
      })),
      createdAt: profile.createdAt,
      locked: profile.manuallyApprovesFollowers,
      counts: {
        followers: (await deps.followers.list('accepted')).length,
        following: accepted.length,
        statuses: await posts.count(),
      },
    });
    const texts = [shown.display_name, profile.bio];
    for (const field of profile.fields) texts.push(field.name, field.value);
    return { ...shown, emojis: await withEmojis(shown.emojis, texts) };
  }

  /** `usuario@dominio` a partir de lo que guardamos de otra cuenta. */
  const remote = (found: RemoteAuthor, actorUri = found.url): Account =>
    account(origin, {
      id: found.id,
      username: found.handle.split('@')[0]!,
      acct: found.handle,
      displayName: found.displayName,
      noteHtml: found.bioHtml,
      emojis: found.emojis,
      bot: found.bot,
      url: found.url,
      uri: actorUri,
      avatarUrl: found.avatarUrl,
      headerUrl: found.headerUrl,
      fields: found.fields,
    });

  async function remoteById(id: string): Promise<Account | null> {
    const found = await accounts.findById(id);
    if (!found) return null;
    const hide = await deps.rejectsMedia(found.actorUri);
    return remote(
      hide ? { ...found, ...withoutFiles(presentAccount(found)) } : found,
      found.actorUri,
    );
  }

  /** A qué responde una publicación, con el identificador que ven las aplicaciones. */
  async function replied(
    parent: Post | RemotePost | null,
    ownerId: string,
  ): Promise<{ id: string; accountId: string } | null> {
    if (!parent || parent.deletedAt) return null;
    return {
      id: statusId(parent),
      accountId: 'accountId' in parent ? parent.accountId : ownerId,
    };
  }

  /** Solo las cuentas que conocemos, y la propia. */
  async function mentionViews(mentions: Mention[], me: Account) {
    const views = await Promise.all(
      mentions.map(async ({ actorUri, handle, url }) => {
        const own = actorUri.startsWith(`${origin}/users/`);
        const id = own ? me.id : (await accounts.findByActorUri(actorUri))?.id;
        const acct = own ? me.acct : handle;
        return id ? { id, username: acct.split('@')[0]!, acct, url } : null;
      }),
    );
    return views.filter((view) => view !== null);
  }

  /** Traduce las vistas de la web; las que apuntan a algo desaparecido se omiten. */
  async function translate(
    items: { view: View; entry: { createdAt: Date; id: string } }[],
    /** Una cita dentro de otra ya no se incluye. */
    withQuotes = true,
  ): Promise<Status[]> {
    const me = await owner();
    if (!me) return [];
    const theirs = new Map(
      (
        await remotePosts.findByIds(
          items.flatMap(({ view }) => (view.kind === 'remote' ? [view.postId] : [])),
        )
      ).map((post) => [post.id, post]),
    );
    const found = await Promise.all(
      items.map(async ({ view, entry }): Promise<Status | null> => {
        if (view.kind === 'local') {
          const post = await posts.findById(view.id);
          if (!post) return null;
          const parent = post.inReplyToId
            ? await posts.findById(post.inReplyToId)
            : post.remoteParent
              ? await remotePosts.findById(post.remoteParent.id)
              : null;
          const shown = status(origin, view, {
            id: post,
            uri: `${origin}/users/${post.authorId}/posts/${post.id}`,
            url: `${origin}/publicaciones/${post.id}`,
            account: me,
            tags: post.tags,
            mentions: await mentionViews(post.mentions, me),
            inReplyTo: await replied(parent, me.id),
          });
          const emojis = await withEmojis(shown.emojis, [
            shown.spoiler_text,
            ...(shown.poll?.options.map((option) => option.title) ?? []),
          ]);
          // En la propia no se vota: que la aplicación enseñe los resultados.
          const voted = shown.poll && { ...shown.poll, voted: true };
          if (withQuotes && view.quote) shown.quote = await ownQuoted(view.quote);
          return { ...shown, emojis, poll: voted };
        }
        const post = theirs.get(view.postId);
        if (!post || !view.author) return null;
        const parent = post.replyToPostId
          ? await posts.findById(post.replyToPostId)
          : post.inReplyToUri
            ? await remotePosts.findByUri(post.inReplyToUri)
            : null;
        const inner = status(origin, view, {
          id: post,
          uri: post.uri,
          url: post.url,
          account: remote(view.author),
          tags: post.tags,
          // Las aplicaciones contestan con estas menciones.
          mentions: await mentionViews(post.mentions, me),
          inReplyTo: await replied(parent, me.id),
        });
        if (withQuotes && view.quote) inner.quote = await quoted(view.quote);
        return view.boostedBy ? reblog(entry, remote(view.boostedBy), inner) : inner;
      }),
    );
    return found.filter((item) => item !== null);
  }

  async function quoted(quote: RemoteQuoteView): Promise<Quote> {
    const found = quote.state === 'accepted' ? await view(quote.post.postId) : null;
    const [shown] = found
      ? await translate([{ view: found.view, entry: found.post }], false)
      : [];
    return shown
      ? { state: 'accepted', quoted_status: shown }
      : { state: 'unauthorized', quoted_status: null };
  }

  async function ownQuoted({ state, post }: OwnQuoteView): Promise<Quote> {
    if (state === 'rejected') return { state, quoted_status: null };
    const found = post && (await quoted({ state: 'accepted', post }));
    if (!found?.quoted_status) return { state: 'unauthorized', quoted_status: null };
    // Pendiente de permiso, la aplicación lo dice y no enseña lo citado.
    return state === 'pending' ? { state, quoted_status: null } : found;
  }

  /** Una publicación por su identificador, propia o ajena. */
  async function view(id: string) {
    const own = await posts.findById(id);
    if (own) {
      if (own.deletedAt) return null;
      const [shown] = await deps.presentLocal([own]);
      return { post: own, view: { kind: 'local', ...shown } as View };
    }
    const post = await remotePosts.findById(id);
    if (!post || post.deletedAt) return null;
    if ((await deps.hiddenAccountIds()).includes(post.accountId)) return null;
    const ref = { post, entryId: post.id };
    const present = await deps.presentRemote([ref]);
    return { post, view: present(ref) as View };
  }

  /** De qué tipo es un aviso, como lo llama Mastodon. */
  async function typeOf(item: Notification) {
    if (item.kind === 'boost') return 'reblog';
    // Las aplicaciones que aún no saben de citas descartarían un aviso «quote».
    if (item.kind === 'quote') return 'mention';
    if (item.kind !== 'follow') return item.kind;
    const who = await accounts.findById(item.accountId);
    const follower = who && (await deps.followers.find(who.actorUri));
    return follower?.state === 'pending' ? 'follow_request' : 'follow';
  }

  async function notificationView(item: Notification) {
    const who = await remoteById(item.accountId);
    if (!who) return null;
    const type = await typeOf(item);
    const about = item.remotePostId ?? item.postId;
    let shown: Status | undefined;
    if (about) {
      const found = await view(about);
      if (found) [shown] = await translate([{ view: found.view, entry: found.post }]);
      // De algo que ya no se puede ver no se avisa.
      if (!shown) return null;
    }
    return {
      id: statusId(item),
      type,
      created_at: item.createdAt.toISOString(),
      account: who,
      ...(shown && { status: shown }),
    };
  }

  return {
    notifications({ types, excluded, accountId }) {
      return async (limit, cursor) => {
        const wanted: Entry[] = [];
        let after = cursor ? decodeCursor(cursor) : null;
        // Filtrar por tipo no debe dejar páginas vacías con más detrás.
        for (let i = 0; i < 10 && wanted.length < limit; i += 1) {
          const rows = await deps.notifications.list(50, after);
          for (const item of rows) {
            if (wanted.length >= limit) break;
            if (accountId && item.accountId !== accountId) continue;
            const type = await typeOf(item);
            if (types.length && !types.includes(type)) continue;
            if (excluded.includes(type)) continue;
            wanted.push({ ...item, present: () => item });
          }
          if (rows.length < 50) break;
          after = rows.at(-1)!;
        }
        return { items: wanted };
      };
    },
    async notificationViews(entries) {
      const shown = await Promise.all(
        entries.map((entry) => notificationView(entry.present() as Notification)),
      );
      return shown.filter((item) => item !== null);
    },
    async followRequests() {
      const pending = await deps.followers.list('pending');
      const found = await accounts.findByActorUris(pending.map((f) => f.actorUri));
      return (await Promise.all(found.map((a) => remoteById(a.id)))).filter(
        (item) => item !== null,
      );
    },
    async connections(id, kind) {
      // De las demás no sabemos a quién siguen: la lista sale vacía.
      if ((await deps.profile())?.id !== id) {
        return (await accounts.findById(id)) ? [] : null;
      }
      if (kind === 'following') {
        return (await deps.following.list())
          .filter((entry) => entry.state === 'accepted')
          .map((entry) => entry.accountId);
      }
      const followers = await deps.followers.list('accepted');
      const known = await accounts.findByActorUris(followers.map((f) => f.actorUri));
      const ids = new Map(known.map((account) => [account.actorUri, account.id]));
      return followers.flatMap((f) => ids.get(f.actorUri) ?? []);
    },
    async searchAccounts(text, limit, following) {
      const wanted = text.replace(/^@/, '');
      // Entre las seguidas se filtra después: se pide de sobra.
      let found = await accounts.search(wanted, following ? 500 : limit);
      if (following) {
        const followed = new Set(
          (await deps.following.list())
            .filter((entry) => entry.state === 'accepted')
            .map((entry) => entry.accountId),
        );
        found = found.filter((a) => followed.has(a.id)).slice(0, limit);
      }
      return (await Promise.all(found.map((a) => remoteById(a.id)))).filter(
        (item) => item !== null,
      );
    },
    async instance() {
      const settings = await deps.settings();
      return {
        title: settings.name,
        description: settings.description,
        contactEmail: settings.contactEmail,
        rules: settings.rules,
        thumbnail: settings.logo
          ? absolute(origin, `/api/instance/logo?v=${settings.logo.updatedAt.getTime()}`)
          : `${origin}/avatar.png`,
        maxCharacters: settings.maxPostLength,
      };
    },
    owner,
    async ownerSource() {
      const profile = await deps.profile();
      return {
        privacy: 'public',
        sensitive: false,
        language: null,
        note: profile?.bio ?? '',
        fields: (profile?.fields ?? []).map((field) => ({
          name: field.name,
          value: field.value,
          verified_at: field.verifiedAt,
        })),
        follow_requests_count: (await deps.followers.list('pending')).length,
      };
    },
    async account(id) {
      const profile = await deps.profile();
      return profile?.id === id ? owner() : remoteById(id);
    },
    async accountByHandle(acct) {
      const wanted = acct.replace(/^@/, '').toLowerCase();
      const profile = await deps.profile();
      const local = wanted.replace(`@${host.toLowerCase()}`, '');
      if (profile?.username === local) return owner();
      const found = await accounts.findByHandle(wanted);
      return found && remoteById(found.id);
    },
    async relationship(id) {
      const found = await accounts.findById(id);
      const own = (await deps.profile())?.id === id;
      if (!found && !own) return null;
      const following = found ? await deps.following.find(id) : null;
      const follower = found ? await deps.followers.find(found.actorUri) : null;
      const muting = found ? await deps.mutes(id) : false;
      return {
        id,
        following: following?.state === 'accepted',
        requested: following?.state === 'pending',
        followed_by: follower?.state === 'accepted',
        requested_by: follower?.state === 'pending',
        showing_reblogs: true,
        notifying: false,
        languages: null,
        blocking: found ? await deps.isBlocked(found.actorUri) : false,
        blocked_by: false,
        muting,
        muting_notifications: muting,
        domain_blocking: false,
        endorsed: false,
        note: '',
      };
    },
    async emojis() {
      return (await deps.emojis()).map((emoji) => emojiView(emoji, true));
    },
    lists: () => deps.lists(),
    ...deps.timelines,
    async pinned(accountId) {
      if ((await deps.profile())?.id !== accountId) return [];
      const own = await deps.pinned();
      const views = await deps.presentLocal(own);
      return translate(
        own.map((entry, i) => ({
          view: { kind: 'local', ...views[i] } as View,
          entry,
        })),
      );
    },
    statuses: (entries: Entry[]) =>
      translate(entries.map((entry) => ({ view: entry.present() as View, entry }))),
    async status(id) {
      const parsed = parseStatusId(id);
      const found = parsed && (await view(parsed.id));
      if (!found) return null;
      const [shown] = await translate([{ view: found.view, entry: found.post }]);
      return shown ?? null;
    },
    async context(id) {
      const parsed = parseStatusId(id);
      if (!parsed) throw new NotFoundError('No existe la publicación.');
      const { items } = await deps.conversation(parsed.id);
      const at = items.findIndex((item) => item.id === parsed.id);
      if (at < 0) return { ancestors: [], descendants: [] };
      // De la publicación hacia arriba: el anterior con menos profundidad, y así.
      const above: string[] = [];
      let depth = items[at]!.depth;
      for (let i = at - 1; i >= 0; i -= 1) {
        if (items[i]!.depth < depth) {
          depth = items[i]!.depth;
          if (items[i]!.post) above.unshift(items[i]!.id);
        }
      }
      const below: string[] = [];
      for (let i = at + 1; i < items.length; i += 1) {
        if (items[i]!.depth <= items[at]!.depth) break;
        if (items[i]!.post) below.push(items[i]!.id);
      }
      const load = async (ids: string[]) => {
        const views = await Promise.all(ids.map(view));
        return translate(
          views
            .filter((item) => item !== null)
            .map((item) => ({ view: item.view, entry: item.post })),
        );
      };
      return { ancestors: await load(above), descendants: await load(below) };
    },
  };
}
