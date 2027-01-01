import sharp from 'sharp';

/** Fondo de los iconos opacos: el mismo de la web en oscuro. */
export const ICON_BACKGROUND = '#17161f';

/**
 * Icono cuadrado a partir del logotipo. El opaco deja margen, porque el sistema
 * lo recorta en círculo o con las esquinas redondeadas.
 */
export async function renderIcon(
  logo: Uint8Array,
  size: number,
  opaque: boolean,
): Promise<Buffer> {
  const inner = opaque ? Math.round(size * 0.7) : size;
  const margin = Math.floor((size - inner) / 2);
  const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
  const art = await sharp(logo)
    .resize(inner, inner, { fit: 'contain', background: transparent })
    .extend({
      top: margin,
      left: margin,
      bottom: size - inner - margin,
      right: size - inner - margin,
      background: transparent,
    })
    .png()
    .toBuffer();
  if (!opaque) return art;
  return sharp(art).flatten({ background: ICON_BACKGROUND }).png().toBuffer();
}
