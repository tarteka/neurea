import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import {
  FILTER_MAX_LENGTH,
  type FilterAction,
  type FilterRepository,
  MAX_FILTERS,
  normalizePhrase,
} from '../domain/filter.ts';

export function filterUseCases(repository: FilterRepository) {
  const list = () => repository.list();
  function phrased(input: string) {
    const phrase = normalizePhrase(input);
    if (!phrase || [...phrase].length > FILTER_MAX_LENGTH) {
      throw new InvalidInputError(
        `El filtro debe tener entre 1 y ${FILTER_MAX_LENGTH} caracteres.`,
        'filter_length',
        { max: FILTER_MAX_LENGTH },
      );
    }
    return phrase;
  }
  return {
    list,
    async update(id: string, input: string, action: FilterAction) {
      const phrase = phrased(input);
      const filters = await list();
      if (!filters.some((f) => f.id === id)) {
        throw new NotFoundError('No existe el filtro.');
      }
      if (filters.some((f) => f.id !== id && f.phrase === phrase)) {
        throw new InvalidInputError('Ya hay un filtro igual.', 'filter_repeated');
      }
      await repository.update(id, phrase, action);
    },
    async save(input: string, action: FilterAction) {
      const phrase = phrased(input);
      const filters = await list();
      if (filters.length >= MAX_FILTERS && !filters.some((f) => f.phrase === phrase)) {
        throw new InvalidInputError(
          `Máximo ${MAX_FILTERS} filtros.`,
          'too_many_filters',
          { max: MAX_FILTERS },
        );
      }
      await repository.save(phrase, action);
      return list();
    },
    async remove(id: string) {
      await repository.remove(id);
      return list();
    },
  };
}
