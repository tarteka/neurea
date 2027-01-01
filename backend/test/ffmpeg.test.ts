// Necesita ffmpeg, que viene en la imagen de producción. Sin él se omite.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cleanWithFfmpeg } from '../src/modules/posts/infrastructure/ffmpeg.ts';

const available = spawnSync('ffmpeg', ['-version']).status === 0;
const directory = mkdtempSync(join(tmpdir(), 'ffmpeg-test-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const video = ['-f', 'lavfi', '-i', 'testsrc=size=64x48:duration=1'];
const audio = ['-f', 'lavfi', '-i', 'sine=duration=1'];
const PRIVATE = 'DATO-PRIVADO';
const tags = ['title', 'artist', 'comment', 'location'].flatMap((key) => [
  '-metadata',
  `${key}=${PRIVATE}`,
]);
tags.push('-metadata', 'creation_time=2020-05-05T10:00:00Z');

const cases: [string, string, string[]][] = [
  ['video/mp4', 'a.mp4', [...video, ...audio, '-c:v', 'mpeg4', '-c:a', 'aac']],
  ['audio/mp4', 'a.m4a', [...audio, '-c:a', 'aac']],
  ['video/webm', 'a.webm', [...video, ...audio, '-c:v', 'libvpx', '-c:a', 'libopus']],
  ['audio/mpeg', 'a.mp3', [...audio, '-c:a', 'libmp3lame']],
  ['audio/ogg', 'a.ogg', [...audio, '-c:a', 'libvorbis']],
];

/** Todo lo que ffprobe sabe del archivo, etiquetas incluidas. */
function probe(data: Uint8Array) {
  return execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', '-'],
    { input: data },
  ).toString();
}

describe.skipIf(!available)('limpieza de audio y vídeo', () => {
  it.each(cases)('quita los metadatos de %s', async (mediaType, name, source) => {
    const file = join(directory, name);
    execFileSync('ffmpeg', ['-v', 'error', ...source, ...tags, '-y', file]);
    const original = readFileSync(file);
    expect(probe(original)).toContain(PRIVATE);

    const clean = await cleanWithFfmpeg(original, mediaType);
    expect(probe(clean)).not.toContain(PRIVATE);
    expect(Buffer.from(clean).includes(PRIVATE)).toBe(false);
    expect(probe(clean)).not.toContain('2020-05-05');
    expect(probe(clean)).toContain('"codec_type": "audio"');
  });

  // Sin el giro, los vídeos verticales del móvil se verían tumbados.
  it('conserva el giro del vídeo', async () => {
    const file = join(directory, 'giro.mp4');
    execFileSync('ffmpeg', ['-v', 'error', ...video, '-c:v', 'mpeg4', '-y', file]);
    const data = readFileSync(file);
    // Matriz de giro de 90° en la cabecera de la pista.
    const matrix = data.indexOf('tkhd') + 44;
    [0, 0x10000, 0, -0x10000, 0, 0, 0, 0, 0x40000000].forEach((value, i) =>
      data.writeInt32BE(value, matrix + i * 4),
    );
    expect(probe(data)).toContain('"rotation"');
    expect(probe(await cleanWithFfmpeg(data, 'video/mp4'))).toContain('"rotation"');
  });

  it('rechaza lo que no es lo que dice ser', async () => {
    const fake = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(100)]);
    await expect(cleanWithFfmpeg(fake, 'audio/ogg')).rejects.toThrow('procesar');
  });
});
