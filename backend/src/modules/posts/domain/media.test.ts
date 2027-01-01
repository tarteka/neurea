import { describe, expect, it } from 'vitest';
import { chunks } from './media.ts';

const file = Buffer.from('0123456789');
const read = (from: number, length: number) =>
  Promise.resolve(file.subarray(from, from + length));
const collect = async (found: AsyncIterable<Buffer>) => {
  const parts: string[] = [];
  for await (const part of found) parts.push(part.toString());
  return parts;
};

describe('envío por trozos', () => {
  it('entrega el intervalo pedido, sin leer de más', async () => {
    expect(await collect(chunks(read, 0, 9, 4))).toEqual(['0123', '4567', '89']);
    expect(await collect(chunks(read, 2, 5, 4))).toEqual(['2345']);
  });

  it('corta si el archivo ya no está entero', async () => {
    await expect(collect(chunks(read, 0, 19, 8))).rejects.toThrow();
  });
});
