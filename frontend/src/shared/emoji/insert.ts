/**
 * Mete un emoticono donde está el cursor del campo. Un nombre `:así:` se separa
 * de las palabras, o no se reconocería.
 */
export function insertAt(
  field: HTMLInputElement | HTMLTextAreaElement | null,
  value: string,
  emoji: string,
): string {
  const start = field?.selectionStart ?? value.length;
  const end = field?.selectionEnd ?? start;
  const before = value.slice(0, start);
  const after = value.slice(end);
  const named = emoji.startsWith(':');
  const left = named && /[\p{L}\p{N}:]$/u.test(before) ? ' ' : '';
  const right = named && /^[\p{L}\p{N}:]/u.test(after) ? ' ' : '';
  return before + left + emoji + right + after;
}
