import { TooManyAttemptsError } from '../domain/account.ts';

interface Window {
  count: number;
  resetsAt: number;
}

const PER_CLIENT = { limit: 5, windowMs: 15 * 60_000 };
/** Techo global, para acotar el coste de CPU de un ataque repartido. */
const GLOBAL = { limit: 30, windowMs: 60_000 };

/** En memoria: suficiente con un solo proceso. */
export function createLoginThrottle(now: () => number = Date.now) {
  const clients = new Map<string, Window>();
  let global: Window = { count: 0, resetsAt: 0 };

  const current = (window: Window | undefined, windowMs: number): Window =>
    window && window.resetsAt > now() ? window : { count: 0, resetsAt: now() + windowMs };

  return {
    /** Cuenta el intento antes de verificarlo, para que no sirva lanzarlos en paralelo. */
    attempt(client: string): void {
      const own = current(clients.get(client), PER_CLIENT.windowMs);
      global = current(global, GLOBAL.windowMs);
      const blocked =
        own.count >= PER_CLIENT.limit
          ? own
          : global.count >= GLOBAL.limit
            ? global
            : null;
      if (blocked) {
        throw new TooManyAttemptsError(Math.ceil((blocked.resetsAt - now()) / 1000));
      }
      if (clients.size >= 10_000) {
        for (const [key, value] of clients) {
          if (value.resetsAt <= now()) clients.delete(key);
        }
      }
      own.count += 1;
      global.count += 1;
      clients.set(client, own);
    },
    succeeded(client: string): void {
      clients.delete(client);
    },
  };
}

export type LoginThrottle = ReturnType<typeof createLoginThrottle>;
