import { InvalidInputError } from '../../../shared/domain/errors.ts';

export const NAME_MAX_LENGTH = 60;
export const DESCRIPTION_MAX_LENGTH = 500;

export const MAX_RETENTION_DAYS = 3650;

export const MIN_POST_LIMIT = 100;
export const MAX_POST_LIMIT = 10_000;

export const ABOUT_MAX_LENGTH = 10_000;
export const MAX_RULES = 30;
export const RULE_MAX_LENGTH = 500;

/** Lo que cuenta la página «Acerca de», que se ve sin sesión. */
export interface AboutSettings {
  /** En Markdown. */
  about: string;
  rules: string[];
  contactEmail: string;
  /** Publicar a qué servidores se les aplican medidas. */
  showModeration: boolean;
}

export function normalizeAbout(input: AboutSettings): AboutSettings {
  const about = input.about.replace(/\r\n?/g, '\n').trim();
  const rules = input.rules
    .map((rule) => rule.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if ([...about].length > ABOUT_MAX_LENGTH) {
    throw new InvalidInputError(
      `«Acerca de» admite hasta ${ABOUT_MAX_LENGTH} caracteres.`,
      'about_too_long',
      { max: ABOUT_MAX_LENGTH },
    );
  }
  if (rules.length > MAX_RULES) {
    throw new InvalidInputError(`Máximo ${MAX_RULES} reglas.`, 'too_many_rules', {
      max: MAX_RULES,
    });
  }
  if (rules.some((rule) => [...rule].length > RULE_MAX_LENGTH)) {
    throw new InvalidInputError(
      `Cada regla admite ${RULE_MAX_LENGTH} caracteres.`,
      'rule_too_long',
      { max: RULE_MAX_LENGTH },
    );
  }
  return { ...input, about, rules };
}

export const DEFAULTS = {
  about: '',
  rules: [] as string[],
  contactEmail: '',
  showModeration: false,
  maxPostLength: 500,
  hideBots: false,
  retentionDays: 90,
  name: 'Neurea',
  description: 'Mi rincón en el Fediverso: una instancia personal y autoalojada.',
};

export interface InstanceSettings extends AboutSettings {
  name: string;
  description: string;
  /** Días que se guarda lo remoto que no te afecta. Cero: para siempre. */
  retentionDays: number;
  /** Caracteres que admite una publicación propia. */
  maxPostLength: number;
  /** Fuera de la cronología federada los bots que no se siguen. */
  hideBots: boolean;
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
      'instance_name_length',
      { max: NAME_MAX_LENGTH },
    );
  }
  return name;
}

export function normalizeDescription(input: string): string {
  const description = input.trim();
  if ([...description].length > DESCRIPTION_MAX_LENGTH) {
    throw new InvalidInputError(
      `La descripción admite hasta ${DESCRIPTION_MAX_LENGTH} caracteres.`,
      'description_too_long',
      { max: DESCRIPTION_MAX_LENGTH },
    );
  }
  return description;
}
