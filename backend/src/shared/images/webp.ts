/** Recodificación de imágenes subidas: elimina metadatos y formatos no admitidos. */
import sharp from 'sharp';
import { InvalidInputError } from '../domain/errors.ts';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Solo se entregan a sharp estos formatos: nada de SVG, HEIF, etc. */
function isAllowedImage(data: Uint8Array, animated: boolean): boolean {
  const head = Buffer.from(data.subarray(0, 12));
  const jpeg = head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const png = head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const webp =
    head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP';
  const gif = animated && /^GIF8[79]a/.test(head.toString('latin1', 0, 6));
  return jpeg || png || webp || gif;
}

export async function toWebp(
  input: Uint8Array,
  resize: { width: number; height: number; fit: 'cover' | 'inside' },
  /** `animated`: conserva el movimiento de un GIF o un WebP, y admite GIF. */
  { animated = false, maxBytes = MAX_IMAGE_BYTES } = {},
) {
  if (input.byteLength > maxBytes || !isAllowedImage(input, animated)) {
    const formats = animated ? 'JPEG, PNG, WebP o GIF' : 'JPEG, PNG o WebP';
    const size = maxBytes < 1024 * 1024 ? `${maxBytes / 1024} KB` : '5 MB';
    throw new InvalidInputError(
      `La imagen debe ser ${formats} de hasta ${size}.`,
      'image_type',
      { formats: animated ? 'JPEG, PNG, WebP, GIF' : 'JPEG, PNG, WebP', size },
    );
  }
  try {
    // El límite de puntos cuenta los de todos los fotogramas.
    const limits = { limitInputPixels: 40_000_000 };
    const moving = animated && ((await sharp(input, limits).metadata()).pages ?? 1) > 1;
    // Recodificar elimina los metadatos (EXIF, ubicación GPS).
    const { data, info } = await sharp(input, {
      ...limits,
      // Una animación no se puede girar; tampoco trae orientación.
      ...(moving ? { animated: true } : { autoOrient: true }),
    })
      .resize({ ...resize, withoutEnlargement: resize.fit === 'inside' })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.pageHeight ?? info.height };
  } catch {
    throw new InvalidInputError('No se pudo leer la imagen.', 'image_unreadable');
  }
}
