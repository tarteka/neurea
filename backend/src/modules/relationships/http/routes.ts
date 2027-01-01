import type { FastifyPluginAsync, onRequestAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { NotFoundError } from '../../../shared/domain/errors.ts';
import { parseInput } from '../../../shared/http/parse.ts';
import { presentAccount } from '../../accounts/http/present.ts';
import type {
  RemoteAccount,
  RemoteAccountRepository,
} from '../../accounts/domain/remote-account.ts';
import type { FollowerRepository } from '../domain/follower.ts';
import type { Following, FollowingRepository } from '../domain/following.ts';

export interface RelationshipRoutesDependencies {
  rejectsMedia: (actorUri: string) => Promise<boolean>;
  search: (query: string) => Promise<RemoteAccount>;
  follow: (accountId: string) => Promise<void>;
  unfollow: (accountId: string) => Promise<void>;
  approveFollower: (accountId: string) => Promise<void>;
  removeFollower: (accountId: string) => Promise<void>;
  accounts: RemoteAccountRepository;
  following: FollowingRepository;
  followers: FollowerRepository;
  isBlocked: (actorUri: string) => Promise<boolean>;
  requireSession: onRequestAsyncHookHandler;
}

const searchSchema = z.object({ q: z.string().min(1).max(300) });
const paramsSchema = z.object({ id: z.uuid() });

export function relationshipRoutes(
  deps: RelationshipRoutesDependencies,
): FastifyPluginAsync {
  const { accounts, following, followers } = deps;

  async function view(account: RemoteAccount, state?: Following | null) {
    const current = state === undefined ? await following.find(account.id) : state;
    const follower = await followers.find(account.actorUri);
    return {
      ...presentAccount(account),
      ...((await deps.rejectsMedia(account.actorUri)) && {
        avatarUrl: null,
        headerUrl: null,
      }),
      following: current?.state ?? 'none',
      followsYou: follower?.state === 'accepted',
      followRequest: follower?.state === 'pending',
      blocked: await deps.isBlocked(account.actorUri),
    };
  }

  const find = async (params: unknown) => {
    const { id } = parseInput(paramsSchema, params);
    const account = await accounts.findById(id);
    if (!account) throw new NotFoundError('No se conoce esa cuenta.');
    return account;
  };

  return async (app) => {
    // Todo requiere sesión: la búsqueda hace peticiones a otros servidores.
    app.addHook('onRequest', deps.requireSession);

    app.get('/accounts/search', async (request, reply) => {
      // Es un GET que consulta otro servidor: que no lo provoque una página ajena.
      const site = request.headers['sec-fetch-site'];
      if (site && site !== 'same-origin' && site !== 'none') {
        return reply.code(403).send({ error: 'forbidden_origin' });
      }
      const { q } = parseInput(searchSchema, request.query);
      return view(await deps.search(q));
    });

    app.get('/accounts/:id', async (request) => view(await find(request.params)));

    app.put('/accounts/:id/follow', async (request) => {
      const account = await find(request.params);
      await deps.follow(account.id);
      return view(account);
    });

    app.delete('/accounts/:id/follow', async (request) => {
      const account = await find(request.params);
      await deps.unfollow(account.id);
      return view(account);
    });

    app.get('/following', async () => {
      const entries = await following.list();
      const found = await accounts.findByIds(entries.map((entry) => entry.accountId));
      return {
        items: await Promise.all(
          found.map((account) =>
            view(
              account,
              entries.find((entry) => entry.accountId === account.id),
            ),
          ),
        ),
      };
    });

    async function listFollowers(state: 'pending' | 'accepted') {
      const uris = (await followers.list(state)).map((follower) => follower.actorUri);
      const found = await accounts.findByActorUris(uris);
      return { items: await Promise.all(found.map((account) => view(account))) };
    }
    app.get('/followers', () => listFollowers('accepted'));
    app.get('/follow-requests', () => listFollowers('pending'));

    app.put('/accounts/:id/follower', async (request) => {
      const account = await find(request.params);
      await deps.approveFollower(account.id);
      return view(account);
    });

    app.delete('/accounts/:id/follower', async (request) => {
      const account = await find(request.params);
      await deps.removeFollower(account.id);
      return view(account);
    });
  };
}
