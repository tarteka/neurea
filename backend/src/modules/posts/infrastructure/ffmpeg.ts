// Quita los metadatos del audio y el vídeo (ubicación, modelo, fechas, carátula…)
// copiando solo las pistas, sin recodificarlas.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { InvalidInputError } from '../../../shared/domain/errors.ts';
import type { AvCleaner } from '../domain/media.ts';

const run = promisify(execFile);

/** Formato de entrada y de salida. Se imponen: ffmpeg no adivina nada. */
const FORMATS: Record<string, [string, string]> = {
  'video/mp4': ['mov', 'mp4'],
  'audio/mp4': ['mov', 'ipod'],
  'video/webm': ['matroska', 'webm'],
  'audio/mpeg': ['mp3', 'mp3'],
  'audio/ogg': ['ogg', 'ogg'],
};

export const cleanWithFfmpeg: AvCleaner = async (input, mediaType) => {
  const [from, to] = FORMATS[mediaType] ?? [];
  if (!from || !to) throw new InvalidInputError('Formato no admitido.', 'media_format');
  // Archivos y no tuberías: el MP4 necesita poder saltar dentro de ellos.
  const directory = await mkdtemp(join(tmpdir(), 'media-'));
  try {
    const source = join(directory, 'in');
    const target = join(directory, 'out');
    await writeFile(source, input);
    const options = [
      ['-nostdin', '-loglevel', 'error'],
      // El archivo no puede hacer que se lea nada más, ni de disco ni de la red.
      ['-protocol_whitelist', 'file', '-f', from, '-i', source],
      // Solo vídeo (sin carátulas) y audio: las pistas de datos llevan el GPS.
      ['-map', '0:V?', '-map', '0:a?'],
      ['-map_metadata', '-1', '-map_chapters', '-1'],
      ['-c', 'copy', '-fflags', '+bitexact'],
      to === 'mp3' ? ['-id3v2_version', '0'] : [],
      to === 'mp4' || to === 'ipod' ? ['-movflags', '+faststart'] : [],
      ['-f', to, target],
    ].flat();
    await run('ffmpeg', options, { timeout: 60_000 });
    return await readFile(target);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      throw new InvalidInputError(
        'Este servidor no puede procesar audio ni vídeo: le falta ffmpeg.',
        'no_ffmpeg',
      );
    }
    throw new InvalidInputError(
      'No se ha podido procesar el audio o vídeo.',
      'av_failed',
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};
