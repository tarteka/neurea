import { InvalidInputError, NotFoundError } from '../../../shared/domain/errors.ts';
import type { FollowingRepository } from '../domain/following.ts';
import { LIST_TITLE_MAX_LENGTH, type ListRepository, MAX_LISTS } from '../domain/list.ts';

export function listUseCases(deps: {
  lists: ListRepository;
  following: Pick<FollowingRepository, 'find'>;
}) {
  const { lists } = deps;

  async function existing(id: string) {
    const found = await lists.find(id);
    if (!found) throw new NotFoundError('No existe la lista.');
    return found;
  }

  function named(input: string) {
    const title = input.trim();
    if (!title || [...title].length > LIST_TITLE_MAX_LENGTH) {
      throw new InvalidInputError(
        `El nombre de la lista admite de 1 a ${LIST_TITLE_MAX_LENGTH} caracteres.`,
        'list_name_length',
        { max: LIST_TITLE_MAX_LENGTH },
      );
    }
    return title;
  }

  return {
    all: () => lists.all(),
    async rename(id: string, input: string) {
      await existing(id);
      await lists.rename(id, named(input));
    },
    async create(input: string) {
      const title = named(input);
      if ((await lists.all()).length >= MAX_LISTS) {
        throw new InvalidInputError(`Máximo ${MAX_LISTS} listas.`, 'too_many_lists', {
          max: MAX_LISTS,
        });
      }
      return lists.create(title);
    },
    async remove(id: string) {
      await lists.remove(id);
    },
    async get(id: string) {
      return { ...(await existing(id)), memberIds: await lists.memberIds(id) };
    },
    /** Solo cuentas seguidas: de las demás no llegan publicaciones. */
    async addMember(id: string, accountId: string) {
      await existing(id);
      if (!(await deps.following.find(accountId))) {
        throw new InvalidInputError(
          'Solo se pueden añadir cuentas que sigues.',
          'list_only_following',
        );
      }
      await lists.addMember(id, accountId);
    },
    async removeMember(id: string, accountId: string) {
      await existing(id);
      await lists.removeMember(id, accountId);
    },
  };
}
