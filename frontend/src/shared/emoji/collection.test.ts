import { describe, expect, it } from 'vitest';
import { MAX_FILES, readCollection, readZip, shortcodeFrom } from './collection';

const text = (value: string) => new TextEncoder().encode(value);

async function deflate(content: Uint8Array<ArrayBuffer>) {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  void writer.write(content);
  void writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

/** Una cabecera de ZIP con los campos que hacen falta. */
function header(size: number, fields: [number, number, 2 | 4][]) {
  const view = new DataView(new ArrayBuffer(size));
  for (const [at, value, bytes] of fields) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
  }
  return new Uint8Array(view.buffer);
}

/** Un ZIP mínimo con los archivos comprimidos. */
async function zip(files: Record<string, Uint8Array<ArrayBuffer>>) {
  const locals: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = await deflate(content);
    locals.push(
      header(30, [
        [0, 0x04034b50, 4],
        [8, 8, 2],
        [26, name.length, 2],
      ]),
      text(name),
      data,
    );
    index.push(
      header(46, [
        [0, 0x02014b50, 4],
        [10, 8, 2],
        [20, data.length, 4],
        [28, name.length, 2],
        [42, offset, 4],
      ]),
      text(name),
    );
    offset += 30 + name.length + data.length;
  }
  const end = header(22, [
    [0, 0x06054b50, 4],
    [10, index.length / 2, 2],
    [16, offset, 4],
  ]);
  const parts = [...locals, ...index, end];
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all.buffer;
}

describe('colecciones de emoticonos', () => {
  it('lee las imágenes de un ZIP y deja vacía la que es enorme', async () => {
    const found = await readZip(
      await zip({
        'gatos/feliz.png': text('imagen'),
        'gatos/enorme.png': new Uint8Array(2_000_000),
        'LEEME.txt': text('no'),
      }),
    );
    expect(found.map(({ name, data }) => [name, data.size])).toEqual([
      ['gatos/feliz.png', 6],
      ['gatos/enorme.png', 0],
    ]);
  });

  it('cuenta las imágenes que no caben', async () => {
    const files = Array.from(
      { length: MAX_FILES + 2 },
      (_, i) => new File(['x'], `e${i}.png`),
    );
    const { items, skipped } = await readCollection(files);
    expect([items.length, skipped]).toEqual([MAX_FILES, 2]);
  });

  it('saca un nombre válido del archivo', () => {
    expect(shortcodeFrom('pack/Gato Feliz (ñ).PNG')).toBe('Gato_Feliz_n');
    expect(shortcodeFrom('á.png')).toBe('emoji_a');
  });
});
