import type { Visibility } from './visibility.ts';

/** Imágenes, audio y vídeo propios adjuntos a publicaciones. */
export const MAX_ATTACHMENTS = 4;
export const DESCRIPTION_MAX_LENGTH = 1500;
/** Subidas sin publicar que se admiten a la vez. */
export const MAX_PENDING_UPLOADS = 20;

export interface Attachment {
  id: string;
  /** Falta en las publicaciones anteriores: eran imágenes WebP. */
  mediaType?: string;
  /** Texto alternativo. */
  description: string;
  width: number;
  height: number;
}

export interface MediaInfo {
  id: string;
  accountId: string;
  mediaType: string;
  /** Cero en audio y vídeo. */
  width: number;
  height: number;
  postId: string | null;
  size: number;
  /** La puesta al subirlo desde una aplicación, antes de publicar. */
  description: string;
}

export interface MediaRepository {
  insert(media: {
    accountId: string;
    mediaType: string;
    data: Uint8Array;
    width: number;
    height: number;
  }): Promise<MediaInfo>;
  /** Sin el contenido. */
  find(id: string): Promise<MediaInfo | null>;
  /** El de una publicación, con lo visible que es esta. */
  findPublished(id: string): Promise<(MediaInfo & { visibility: Visibility }) | null>;
  /** `length` bytes a partir de `start`: no hace falta cargar el archivo entero. */
  read(id: string, start: number, length: number): Promise<Uint8Array>;
  /** Solo mientras no esté publicado. */
  describe(id: string, accountId: string, description: string): Promise<void>;
  attach(ids: string[], postId: string): Promise<void>;
  remove(ids: string[]): Promise<void>;
  removeByPost(postId: string): Promise<void>;
  /** Borra las subidas sin publicar anteriores a la fecha. */
  removePending(before: Date): Promise<void>;
  countPending(): Promise<number>;
}

export type ImageProcessor = (
  input: Uint8Array,
) => Promise<{ data: Uint8Array; width: number; height: number }>;

/** Devuelve el mismo contenido sin metadatos. */
export type AvCleaner = (input: Uint8Array, mediaType: string) => Promise<Uint8Array>;

export const MAX_AV_BYTES = 40 * 1024 * 1024;

const ascii = (data: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...data.subarray(from, to));

/** Audio o vídeo reconocido por su cabecera, no por lo que diga quien lo sube. */
export function sniffAudioVideo(data: Uint8Array): string | null {
  if (ascii(data, 4, 8) === 'ftyp') {
    const brand = ascii(data, 8, 12);
    if (brand === 'M4A ') return 'audio/mp4';
    // HEIC y AVIF comparten contenedor: solo marcas de vídeo.
    return /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)$/.test(brand) ? 'video/mp4' : null;
  }
  if (ascii(data, 0, 4) === 'OggS') return 'audio/ogg';
  if (data[0] === 0x1a && data[1] === 0x45 && data[2] === 0xdf && data[3] === 0xa3) {
    return 'video/webm';
  }
  const frame = data[0] === 0xff && [0xfb, 0xf3, 0xf2].includes(data[1] ?? 0);
  return ascii(data, 0, 3) === 'ID3' || frame ? 'audio/mpeg' : null;
}

/** Lo que se tiene a la vez en memoria al enviar un archivo. */
export const SEND_CHUNK_BYTES = 1024 * 1024;

/** De `start` a `end`, ambos incluidos, leídos de uno en uno según se envían. */
export async function* chunks(
  read: (start: number, length: number) => Promise<Uint8Array>,
  start: number,
  end: number,
  size = SEND_CHUNK_BYTES,
): AsyncGenerator<Buffer> {
  for (let from = start; from <= end; from += size) {
    const length = Math.min(size, end - from + 1);
    const data = await read(from, length);
    // Borrado a medio envío: mejor cortar que dar por entero un archivo incompleto.
    if (data.byteLength !== length) throw new Error('El archivo ha cambiado.');
    yield Buffer.from(data);
  }
}
