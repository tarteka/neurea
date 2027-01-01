import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type { RelayPublisher, RelayRepository } from '../domain/relay.ts';

export const MAX_RELAYS = 5;

export function relayUseCases(deps: {
  relays: RelayRepository;
  publisher: RelayPublisher;
  isBlocked: (uri: string) => Promise<boolean>;
  ownOrigin: string;
  /** Solo pruebas en local: admite HTTP. */
  allowInsecure?: boolean;
}) {
  const { relays, publisher } = deps;

  return {
    list: () => relays.list(),

    async add(url: string) {
      const parsed = URL.canParse(url.trim()) ? new URL(url.trim()) : null;
      const secure =
        parsed?.protocol === 'https:' ||
        (deps.allowInsecure === true && parsed?.protocol === 'http:');
      if (!parsed || !secure || parsed.username || parsed.password) {
        throw new InvalidInputError(
          'Escribe la dirección HTTPS de la bandeja del relay.',
          'relay_https',
        );
      }
      parsed.hash = '';
      if (parsed.origin === new URL(deps.ownOrigin).origin) {
        throw new InvalidInputError(
          'Esa dirección es la de esta instancia.',
          'relay_self',
        );
      }
      if (await deps.isBlocked(parsed.href)) {
        throw new InvalidInputError('Ese dominio está bloqueado.', 'domain_blocked');
      }
      if ((await relays.list()).length >= MAX_RELAYS) {
        throw new InvalidInputError(
          `Como mucho ${MAX_RELAYS} relays.`,
          'too_many_relays',
          { max: MAX_RELAYS },
        );
      }
      const relay = await relays.add({
        inboxUri: parsed.href,
        followUri: await publisher.createFollowUri(),
      });
      if (!relay)
        throw new InvalidInputError('Ese relay ya está añadido.', 'relay_exists');
      await publisher.subscribe(relay);
      return relay;
    },

    async remove(id: string): Promise<void> {
      const relay = (await relays.list()).find((found) => found.id === id);
      if (!relay) throw new NotFoundError('Ese relay no existe.');
      await relays.remove(id);
      await publisher.unsubscribe(relay);
    },
  };
}
