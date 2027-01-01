export interface PickedFile {
  id: string;
  name: string;
  description: string;
  mediaType: string;
  /** Para la miniatura; vacío si el navegador no puede crearla. */
  previewUrl: string;
}

/** Libera las miniaturas creadas en el navegador. */
export function releasePreviews(files: PickedFile[]) {
  for (const { previewUrl } of files) {
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
  }
}
