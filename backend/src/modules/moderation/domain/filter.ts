/** Filtros por palabras o etiquetas sobre lo que llega de otros. Solo cambian lo que ves. */

export const FILTER_ACTIONS = ['warn', 'hide'] as const;
export type FilterAction = (typeof FILTER_ACTIONS)[number];

export const FILTER_MAX_LENGTH = 100;
export const MAX_FILTERS = 100;

export interface Filter {
  id: string;
  phrase: string;
  action: FilterAction;
}

export interface FilterRepository {
  /** Del más antiguo al más reciente. */
  list(): Promise<Filter[]>;
  /** Si la frase ya estaba, cambia qué se hace con ella. */
  save(phrase: string, action: FilterAction): Promise<void>;
  remove(id: string): Promise<void>;
  update(id: string, phrase: string, action: FilterAction): Promise<void>;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
};

/** El texto que se lee en un HTML ya saneado. */
export const readableText = (html: string): string =>
  html
    .replace(/<(br|\/p|\/li|\/blockquote|\/h\d)\b[^>]*>/gi, ' ')
    // Sin espacio: una etiqueta llega como `#<span>nombre</span>`.
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name]!);

export const normalizePhrase = (text: string): string =>
  text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

const WORD = '[\\p{L}\\p{N}_]';

/** Palabra o frase entera: «sol» no está en «soledad». */
function pattern(phrase: string): RegExp {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = new RegExp(`^${WORD}`, 'u').test(phrase) ? `(?<!${WORD})` : '';
  const end = new RegExp(`${WORD}$`, 'u').test(phrase) ? `(?!${WORD})` : '';
  return new RegExp(`${start}${escaped}${end}`, 'u');
}

/** El filtro que afecta a unos textos; si son varios, manda el que oculta. */
export function filterMatcher(filters: Filter[]) {
  const compiled = [...filters]
    .sort((a, b) => Number(b.action === 'hide') - Number(a.action === 'hide'))
    .map((filter) => ({ filter, regex: pattern(filter.phrase) }));
  return (texts: string[]): Filter | null => {
    if (!compiled.length) return null;
    const text = normalizePhrase(texts.join(' \n '));
    return compiled.find(({ regex }) => regex.test(text))?.filter ?? null;
  };
}
