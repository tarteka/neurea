/** Las aplicaciones envían JSON, formularios o `multipart`, según cuál sea. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { InvalidInputError } from '../../../shared/domain/errors.ts';

/** Una sola pasada: buscar cada clave en todo el cuerpo es cuadrático. */
function collect<T>(entries: Iterable<[string, T]>) {
  const fields = new Map<string, T | T[]>();
  for (const [key, value] of entries) {
    if (!key.endsWith('[]')) {
      fields.set(key, value);
      continue;
    }
    const name = key.slice(0, -2);
    const list = fields.get(name);
    if (Array.isArray(list)) list.push(value);
    else fields.set(name, [value]);
  }
  return Object.fromEntries(fields);
}

export const parseForm = (body: string) => collect(new URLSearchParams(body));

/** Los archivos llegan como `File`. */
export async function parseMultipart(contentType: string, body: Buffer) {
  try {
    const parsed = new Response(new Uint8Array(body), {
      headers: { 'content-type': contentType },
    });
    return collect(await parsed.formData());
  } catch {
    throw new InvalidInputError('El formulario no se entiende.', 'bad_request');
  }
}

/** En el ámbito de `app`, con el tamaño máximo indicado. */
export function acceptForms(app: FastifyInstance, bodyLimit: number) {
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string', bodyLimit },
    (_request, body, done) => done(null, parseForm(body as string)),
  );
  app.addContentTypeParser(
    'multipart/form-data',
    { parseAs: 'buffer', bodyLimit },
    (request: FastifyRequest, body: Buffer) =>
      parseMultipart(request.headers['content-type']!, body),
  );
}
