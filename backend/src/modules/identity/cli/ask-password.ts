import { assertValidPassword, InvalidInputError } from '../domain/account.ts';
import type { Prompter } from './prompter.ts';

/**
 * Pide la contraseña dos veces. Si `attempts` es mayor que uno, un error se explica
 * y se vuelve a preguntar en lugar de abandonar.
 */
export async function askPassword(
  prompter: Prompter,
  attempts: number,
  report: (message: string) => void,
): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const password = await prompter.ask('Contraseña (mínimo 12 caracteres): ', true);
      // Se comprueba antes de pedir que se repita.
      assertValidPassword(password);
      if (password !== (await prompter.ask('Repite la contraseña: ', true))) {
        throw new InvalidInputError('Las contraseñas no coinciden.');
      }
      return password;
    } catch (error) {
      if (!(error instanceof InvalidInputError) || attempt >= attempts) throw error;
      report(error.message);
    }
  }
}
