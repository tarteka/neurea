import type { Visibility } from './api';

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  public: 'Pública',
  unlisted: 'Sin listar',
  followers: 'Solo seguidores',
  direct: 'Mensaje directo',
};
