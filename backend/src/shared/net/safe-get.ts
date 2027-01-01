/**
 * GET a una dirección elegida por otro. Contra SSRF: solo HTTPS, solo direcciones
 * públicas (se comprueba la IP a la que se conecta, también tras redirigir), con
 * tiempo y tamaño limitados y sin enviar credenciales.
 */
import { lookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}

/** En IPv6 solo se admite el rango global, sin los que encapsulan IPv4. */
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const tunnels = new BlockList();
tunnels.addSubnet('2001::', 32, 'ipv6');
tunnels.addSubnet('2001:db8::', 32, 'ipv6');
tunnels.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  return (
    family === 6 && globalV6.check(address, 'ipv6') && !tunnels.check(address, 'ipv6')
  );
}

export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    const safe = addresses.every((entry) => isPublicAddress(entry.address));
    const first = addresses[0];
    if (!safe || !first) return callback(new Error('Dirección no permitida.'), []);
    if (options.all) return callback(null, addresses);
    return callback(null, first.address, first.family);
  });
};

export interface SafeGetOptions {
  accept: string;
  maxBytes: number;
  /** En vez de descartar lo que pasa del máximo, se queda con el principio. */
  truncate?: boolean;
  /** Solo pruebas: permite HTTP y direcciones privadas. */
  allowPrivateAddress?: boolean;
}

export async function safeGet(
  url: string,
  options: SafeGetOptions,
): Promise<string | null> {
  return (await safeGetBytes(url, options))?.toString() ?? null;
}

export async function safeGetBytes(
  url: string,
  options: SafeGetOptions,
  redirects = 0,
): Promise<Buffer | null> {
  if (!URL.canParse(url)) return null;
  const target = new URL(url);
  const insecure = options.allowPrivateAddress === true;
  if (target.protocol !== 'https:' && !(insecure && target.protocol === 'http:')) {
    return null;
  }
  if (target.username || target.password) return null;
  // Con una IP literal no se consulta el DNS: se comprueba aquí.
  const host = target.hostname.replace(/^\[|\]$/g, '');
  if (!insecure && isIP(host) && !isPublicAddress(host)) return null;

  const response = await new Promise<{ location?: string; body?: Buffer } | null>(
    (resolve) => {
      const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
      const request = send(
        target,
        {
          headers: { accept: options.accept, 'user-agent': 'neurea' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          ...(!insecure && { lookup: publicLookup }),
        },
        (incoming) => {
          const status = incoming.statusCode ?? 0;
          if (status >= 300 && status < 400 && incoming.headers.location) {
            incoming.destroy();
            return resolve({ location: incoming.headers.location });
          }
          if (status !== 200) {
            incoming.destroy();
            return resolve(null);
          }
          const chunks: Buffer[] = [];
          let size = 0;
          incoming.on('data', (chunk: Buffer) => {
            size += chunk.length;
            chunks.push(chunk);
            if (size > options.maxBytes) {
              resolve(options.truncate ? { body: Buffer.concat(chunks) } : null);
              incoming.destroy();
            }
          });
          incoming.on('end', () => resolve({ body: Buffer.concat(chunks) }));
          incoming.on('error', () => resolve(null));
        },
      );
      request.on('error', () => resolve(null));
      request.end();
    },
  );
  if (response?.location) {
    if (redirects >= MAX_REDIRECTS) return null;
    const next = new URL(response.location, target).href;
    return safeGetBytes(next, options, redirects + 1);
  }
  return response?.body ?? null;
}
