import { InvalidInputError } from '../../../shared/domain/errors.ts';

export const NAME_MAX_LENGTH = 60;
export const DESCRIPTION_MAX_LENGTH = 500;

export const MAX_RETENTION_DAYS = 3650;

export const DEFAULTS = {
  retentionDays: 90,
  name: 'Neurea',
  description: 'Mi rincón en el Fediverso: una instancia personal y autoalojada.',
};

export interface InstanceSettings {
  name: string;
  description: string;
  /** Días que se guarda lo remoto que no te afecta. Cero: para siempre. */
  retentionDays: number;
  /** Null mientras se use el logotipo que trae la aplicación. */
  logo: { data: Uint8Array; updatedAt: Date } | null;
}

export interface SettingsRepository {
  find(): Promise<InstanceSettings | null>;
  save(changes: Partial<InstanceSettings>): Promise<void>;
}

export function normalizeName(input: string): string {
  const name = input.replace(/\s+/g, ' ').trim();
  if (!name || [...name].length > NAME_MAX_LENGTH) {
    throw new InvalidInputError(
      `El nombre debe tener entre 1 y ${NAME_MAX_LENGTH} caracteres.`,
    );
  }
  return name;
}

export function normalizeDescription(input: string): string {
  const description = input.trim();
  if ([...description].length > DESCRIPTION_MAX_LENGTH) {
    throw new InvalidInputError(
      `La descripción admite hasta ${DESCRIPTION_MAX_LENGTH} caracteres.`,
    );
  }
  return description;
}
