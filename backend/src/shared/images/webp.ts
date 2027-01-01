/** Recodificación de imágenes subidas: elimina metadatos y formatos no admitidos. */
import sharp from 'sharp';
import { InvalidInputError } from '../domain/errors.ts';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Solo se entregan a sharp estos formatos: nada de SVG, HEIF, etc. */
function isAllowedImage(data: Uint8Array): boolean {
  const head = Buffer.from(data.subarray(0, 12));
  const jpeg = head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const png = head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const webp =
    head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP';
  return jpeg || png || webp;
}

export async function toWebp(
  input: Uint8Array,
  resize: { width: number; height: number; fit: 'cover' | 'inside' },
) {
  if (input.byteLength > MAX_IMAGE_BYTES || !isAllowedImage(input)) {
    throw new InvalidInputError('La imagen debe ser JPEG, PNG o WebP de hasta 5 MB.');
  }
  try {
    // Recodificar elimina los metadatos (EXIF, ubicación GPS).
    const { data, info } = await sharp(input, {
      limitInputPixels: 40_000_000,
      autoOrient: true,
    })
      .resize({ ...resize, withoutEnlargement: resize.fit === 'inside' })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new InvalidInputError('No se pudo leer la imagen.');
  }
}
