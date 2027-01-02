/** Publicaciones propias fijadas en el perfil. */
export const MAX_PINS = 5;

export interface PinRepository {
  /** Fijar dos veces no hace nada. */
  add(postId: string): Promise<void>;
  remove(postId: string): Promise<void>;
  /** Las fijadas sin borrar, de la última en fijarse a la primera. */
  list(): Promise<string[]>;
}
