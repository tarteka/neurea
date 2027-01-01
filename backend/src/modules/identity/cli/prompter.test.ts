import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { askPassword } from './ask-password.ts';
import { terminalPrompter } from './prompter.ts';

/** Un terminal simulado: teclea cada respuesta cuando aparece su pregunta. */
function terminal(...answers: string[]) {
  const input = new PassThrough();
  const screen = new PassThrough();
  let shown = '';
  screen.on('data', (chunk: Buffer) => {
    const text = chunk.toString();
    shown += text;
    if (/: $/.test(text) && answers.length) {
      const answer = answers.shift()!;
      setImmediate(() => {
        for (const key of answer) input.write(key);
        input.write('\r');
      });
    }
  });
  return { prompter: terminalPrompter(input, screen), shown: () => shown };
}

const PASSWORD = 'clave-ñ-@#-de-prueba';

describe('contraseña en el terminal', () => {
  it('recibe todo lo tecleado sin mostrarlo', async () => {
    const { prompter, shown } = terminal(PASSWORD, PASSWORD);
    await expect(askPassword(prompter, 1, () => {})).resolves.toBe(PASSWORD);
    expect(shown()).toContain('*'.repeat([...PASSWORD].length));
    expect(shown()).not.toContain('prueba');
    prompter.close();
  });

  it('explica el error y vuelve a preguntar', async () => {
    const { prompter } = terminal('corta', PASSWORD, 'distinta', PASSWORD, PASSWORD);
    const errors: string[] = [];
    await expect(askPassword(prompter, 3, (m) => errors.push(m))).resolves.toBe(PASSWORD);
    expect(errors).toEqual([
      'La contraseña debe tener entre 12 y 128 caracteres; se han recibido 5.',
      'Las contraseñas no coinciden.',
    ]);
    prompter.close();
  });
});
