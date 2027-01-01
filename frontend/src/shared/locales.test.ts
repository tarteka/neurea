import { describe, expect, it } from 'vitest';
import es from '../locales/es.json';
import { LANGUAGES } from './i18n';

/** `{ 'a.b': ['{{n}}'] }`: cada clave con sus huecos; los plurales cuentan como una. */
function outline(node: object, prefix = ''): Record<string, string[]> {
  return Object.entries(node).reduce<Record<string, string[]>>((all, [key, value]) => {
    const name = prefix + key.replace(/_(zero|one|two|few|many|other)$/, '');
    if (typeof value === 'object') {
      return { ...all, ...outline(value as object, `${name}.`) };
    }
    const holes = String(value).match(/\{\{\w+\}\}/g) ?? [];
    all[name] = [...new Set([...(all[name] ?? []), ...holes])].sort();
    return all;
  }, {});
}

describe('traducciones', () => {
  it.each(Object.entries(LANGUAGES))(
    '%s tiene las mismas claves y huecos que el español',
    (_code, { translation }) => {
      expect(outline(translation)).toEqual(outline(es));
    },
  );
});
