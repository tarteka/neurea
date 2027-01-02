/** Un segundo servidor ActivityPub real (con Fedify), en 127.0.0.1. */
import { createServer } from 'node:net';
import { createFederation, generateCryptoKeyPair, MemoryKvStore } from '@fedify/fedify';
import { fedifyPlugin } from '@fedify/fastify';
import {
  Accept,
  type Activity,
  Announce,
  Collection,
  Create,
  Delete,
  Document,
  Emoji,
  Endpoints,
  Flag,
  QuoteRequest,
  Follow,
  Hashtag,
  Image,
  Link,
  Like,
  Mention,
  Note,
  Person,
  Reject,
  Service,
  PUBLIC_COLLECTION,
  Question,
  QuoteAuthorization,
  Undo,
  Update,
  Add,
  Remove,
} from '@fedify/vocab';
import Fastify from 'fastify';

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

export async function startFakeRemote() {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const keys = await generateCryptoKeyPair('RSASSA-PKCS1-v1_5');
  const received: Activity[] = [];
  const notes = new Map<string, Note>();
  const state = {
    requests: 0,
    failInbox: 0,
    autoAccept: true,
    bio: '<p>Soy bob</p>',
    /** Con él, Bob usa un emoticono propio en el nombre y la biografía. */
    emoji: false,
    bot: false,
    /** Una página web cualquiera, para verificar enlaces. */
    page: '',
    /** Lo que responde la API pública de etiquetas. */
    tagged: [] as string[],
    /** Como relay: a quién reenvía, y si contesta que sí. */
    subscribers: [] as { id: URL; inboxId: URL }[],
  };

  const federation = createFederation<void>({
    kv: new MemoryKvStore(),
    origin,
    allowPrivateAddress: true,
  });
  federation
    .setActorDispatcher('/users/{identifier}', async (ctx, identifier) => {
      // mallory existe, pero bob no puede hablar en su nombre.
      if (identifier === 'mallory') {
        return new Person({
          id: ctx.getActorUri(identifier),
          preferredUsername: identifier,
          inbox: ctx.getInboxUri(identifier),
        });
      }
      // alice es otra cuenta del mismo servidor, que también firma lo suyo.
      if (!['bob', 'alice', 'relay'].includes(identifier)) return null;
      const [pair] = await ctx.getActorKeyPairs(identifier);
      const Actor = state.bot ? Service : Person;
      return new Actor({
        id: ctx.getActorUri(identifier),
        preferredUsername: identifier,
        inbox: ctx.getInboxUri(identifier),
        endpoints: new Endpoints({ sharedInbox: ctx.getInboxUri() }),
        name: identifier === 'relay' ? 'Relay' : state.emoji ? 'Bob :gato:' : 'Bob',
        summary: state.bio,
        tags: state.emoji
          ? [
              new Emoji({
                id: new URL(`${origin}/emojis/gato`),
                name: ':gato:',
                icon: new Image({ url: new URL(`${origin}/gato.png`) }),
              }),
            ]
          : [],
        publicKey: pair!.cryptographicKey,
      });
    })
    .setKeyPairsDispatcher((_ctx, identifier) =>
      ['bob', 'alice', 'relay'].includes(identifier) ? [keys] : [],
    );
  federation.setObjectDispatcher(
    Note,
    '/notes/{id}',
    (_ctx, { id }) => notes.get(id) ?? null,
  );
  const stamps = new Map<string, QuoteAuthorization>();
  federation.setObjectDispatcher(
    QuoteAuthorization,
    '/stamps/{id}',
    (_ctx, { id }) => stamps.get(id) ?? null,
  );
  const record = (_ctx: unknown, activity: Activity) => {
    received.push(activity);
  };
  federation
    .setInboxListeners('/users/{identifier}/inbox', '/inbox')
    .on(Flag, record)
    .on(QuoteRequest, record)
    .on(Follow, async (ctx, follow) => {
      received.push(follow);
      if (!state.autoAccept) return;
      const sender = await follow.getActor(ctx);
      if (!sender?.id || !sender.inboxId) return;
      // Seguir «todo lo público» es suscribirse al relay.
      const relaying = follow.objectId?.href === PUBLIC_COLLECTION.href;
      const identifier = relaying ? 'relay' : 'bob';
      if (relaying) state.subscribers.push({ id: sender.id, inboxId: sender.inboxId });
      await ctx.sendActivity(
        { identifier },
        sender,
        new Accept({
          id: new URL(`${origin}/accepts/${received.length}`),
          actor: ctx.getActorUri(identifier),
          object: follow,
        }),
      );
    })
    .on(Undo, record)
    .on(Like, record)
    .on(Announce, record)
    .on(Accept, record)
    .on(Reject, record)
    .on(Create, async (ctx, create) => {
      received.push(create);
      // El relay reenvía tal cual, con la firma del autor.
      if (ctx.recipient === 'relay' && state.subscribers.length) {
        await ctx.forwardActivity({ identifier: 'relay' }, state.subscribers);
      }
    })
    .on(Delete, record)
    .on(Add, record)
    .on(Remove, record)
    .on(Update, record);

  const app = Fastify();
  app.addHook('onRequest', async (request, reply) => {
    state.requests += 1;
    if (request.method === 'POST' && state.failInbox > 0) {
      state.failInbox -= 1;
      return reply.code(500).send();
    }
    return undefined;
  });
  app.get('/yo', (_request, reply) => reply.type('text/html').send(state.page));
  app.get('/api/v1/timelines/tag/:tag', () => state.tagged.map((uri) => ({ uri })));
  await app.register(fedifyPlugin, { federation, contextDataFactory: () => undefined });
  await app.listen({ port, host: '127.0.0.1' });

  const context = federation.createContext(new URL(origin));
  const actorUri = context.getActorUri('bob');

  let announced = 0;

  /** Publicación de bob, para meter en un Create o un Update. */
  const note = (
    id: string,
    content: string,
    extra: {
      summary?: string;
      sensitive?: boolean;
      to?: URL;
      ccs?: URL[];
      attribution?: URL;
      replyTarget?: URL;
      mention?: URL;
      /** Direcciones de las respuestas. */
      repliesAt?: URL[];
      hashtag?: string;
      linked?: string;
      /** Cita de Mastodon (FEP-044f), su permiso y la de los formatos antiguos. */
      quote?: URL;
      quoteAuthorization?: URL;
      quoteUrl?: URL;
      attachments?: {
        url: string;
        description: string;
        mediaType?: string;
        /** Como el puente de Bluesky: `Image` y sin formato. */
        untyped?: boolean;
      }[];
    } = {},
  ) => {
    const { mention, attachments, repliesAt, hashtag, linked, ...rest } = extra;
    const tags = [
      ...(mention ? [new Mention({ href: mention, name: '@ana' })] : []),
      ...(hashtag ? [new Hashtag({ name: `#${hashtag}` })] : []),
    ];
    const created = new Note({
      id: new URL(`${origin}/notes/${id}`),
      attribution: actorUri,
      to: PUBLIC_COLLECTION,
      content,
      ...rest,
      ...(attachments && {
        attachments: attachments.map((file) =>
          file.untyped
            ? new Image({ url: new URL(file.url), name: file.description })
            : new Document({
                url: new URL(file.url),
                mediaType: file.mediaType ?? 'image/jpeg',
                name: file.description,
              }),
        ),
      }),
      ...(linked && { attachments: [new Link({ href: new URL(linked) })] }),
      ...(tags.length && { tags }),
      ...(repliesAt && { replies: new Collection({ items: repliesAt }) }),
    });
    notes.set(id, created);
    return created;
  };

  /** El permiso de bob para que alguien cite una publicación suya. */
  const stamp = (id: string, interactingObject: URL, interactionTarget: URL) => {
    const url = new URL(`${origin}/stamps/${id}`);
    stamps.set(
      id,
      new QuoteAuthorization({
        id: url,
        attribution: actorUri,
        interactingObject,
        interactionTarget,
      }),
    );
    return url;
  };

  /** Una encuesta de bob, con los totales que él dice tener. */
  const question = (id: string, options: Record<string, number>) =>
    new Question({
      id: new URL(`${origin}/notes/${id}`),
      attribution: actorUri,
      to: PUBLIC_COLLECTION,
      content: '<p>¿Té o café?</p>',
      exclusiveOptions: Object.entries(options).map(
        ([name, totalItems]) =>
          new Note({ name, replies: new Collection({ totalItems }) }),
      ),
      endTime: Temporal.Now.instant().add({ hours: 1 }),
      voters: Object.values(options).reduce((a, b) => a + b, 0),
    });

  const relayInbox = new URL(`${origin}/users/relay/inbox`);

  return {
    note,
    stamp,
    question,
    origin,
    actorUri,
    relayUri: context.getActorUri('relay'),
    relayInbox,
    /** Anuncia una dirección, como algunos relays. */
    announce(to: { actorId: URL; inbox: URL }, object: URL) {
      return context.sendActivity(
        { identifier: 'relay' },
        { id: to.actorId, inboxId: to.inbox },
        new Announce({
          id: new URL(`${origin}/announces/${++announced}`),
          actor: context.getActorUri('relay'),
          object,
          to: PUBLIC_COLLECTION,
        }),
      );
    },
    received,
    state,
    /** Envía una actividad firmada al buzón compartido de `to`; por defecto, por bob. */
    send(to: { actorId: URL; inbox: URL }, activity: Activity, identifier = 'bob') {
      return context.sendActivity(
        { identifier },
        { id: to.actorId, inboxId: to.inbox },
        activity,
      );
    },
    close: () => app.close(),
  };
}

export async function until(condition: () => unknown, timeoutMs = 10_000) {
  const limit = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > limit) throw new Error('No ocurrió a tiempo.');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
