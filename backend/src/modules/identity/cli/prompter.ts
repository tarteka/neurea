/** Preguntas en el terminal. Lo secreto se ve como asteriscos. */
import { clearLine, cursorTo } from 'node:readline';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

export interface Prompter {
  ask(question: string, secret?: boolean): Promise<string>;
  close(): void;
}

export function terminalPrompter(
  input: NodeJS.ReadableStream,
  screen: NodeJS.WritableStream,
): Prompter {
  let mask: string | null = null;
  const output = new Writable({
    write(chunk: Buffer | string, _encoding, done) {
      const text = chunk.toString();
      if (mask === null) screen.write(text);
      // En vez del texto, se redibuja la línea con un asterisco por carácter.
      else if (!text.includes('\n')) {
        clearLine(screen, 0);
        cursorTo(screen, 0);
        screen.write(mask + '*'.repeat([...readline.line].length));
      }
      done();
    },
  });
  const readline = createInterface({ input, output, terminal: true });

  return {
    async ask(question, secret = false) {
      const answer = readline.question(question);
      if (secret) mask = question;
      const value = await answer;
      if (secret) screen.write('\n');
      mask = null;
      return value;
    },
    close: () => readline.close(),
  };
}
