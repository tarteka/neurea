/** Lee los archivos elegidos, incluidos los de un ZIP, y les pone nombre. */
export const MAX_EMOJI_BYTES = 512 * 1024;
export const MAX_FILES = 1000;

export interface Candidate {
  shortcode: string;
  /** La carpeta dentro del ZIP, si la hay. */
  folder: string;
  file: Blob;
}

const IMAGE = /\.(png|jpe?g|webp|gif)$/i;

/** De «Gato Feliz.png» sale `gato_feliz`. */
export function shortcodeFrom(filename: string): string {
  const name = filename
    .replace(/^.*\//, '')
    .replace(/\.[^.]*$/, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return name.length < 2 ? `emoji_${name}` : name;
}

/** Descomprime parando en cuanto se pasa del máximo. */
async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Blob | null> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  // Los errores salen al leer.
  void writer.write(data).catch(() => {});
  void writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(chunks);
    size += value.length;
    if (size > MAX_EMOJI_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

/** Solo lo necesario del formato ZIP: sin cifrado ni archivos de más de 4 GB. */
export async function readZip(
  buffer: ArrayBuffer,
): Promise<{ name: string; data: Blob }[]> {
  const view = new DataView(buffer);
  // El índice se anuncia al final, tras un comentario de hasta 64 KB.
  let end = buffer.byteLength - 22;
  const first = Math.max(0, end - 65_536);
  while (end >= first && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < first) throw new Error('zip');

  const found: { name: string; data: Blob }[] = [];
  const total = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < total; i += 1) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    at += 46 + nameLength + skip;
    if (!IMAGE.test(name) || name.startsWith('__MACOSX/')) continue;
    // Las que no caben solo se cuentan: no se descomprimen.
    if (found.length >= MAX_FILES) {
      found.push({ name, data: new Blob([]) });
      continue;
    }

    const start =
      local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const bytes = new Uint8Array(buffer, start, size);
    const data =
      method === 8
        ? await inflate(bytes)
        : method === 0 && size <= MAX_EMOJI_BYTES
          ? new Blob([bytes])
          : null;
    // Lo demasiado grande se queda vacío: se informará como fallido.
    found.push({ name, data: data ?? new Blob([]) });
  }
  return found;
}

/** `skipped`: cuántas imágenes se quedan fuera por pasar del máximo. */
export async function readCollection(
  files: File[],
): Promise<{ items: Candidate[]; skipped: number }> {
  const entries: { name: string; data: Blob }[] = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      entries.push(...(await readZip(await file.arrayBuffer())));
    } else {
      entries.push({ name: file.name, data: file });
    }
  }
  const used = new Set<string>();
  const items = entries.slice(0, MAX_FILES).map(({ name, data }) => {
    const base = shortcodeFrom(name);
    let shortcode = base;
    // Dos archivos con el mismo nombre no se pisan.
    for (let n = 2; used.has(shortcode); n += 1) {
      shortcode = `${base.slice(0, 31 - String(n).length)}_${n}`;
    }
    used.add(shortcode);
    const folder = name.split('/').slice(-2, -1)[0] ?? '';
    return { shortcode, folder: folder.slice(0, 40), file: data };
  });
  return { items, skipped: entries.length - items.length };
}
