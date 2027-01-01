import type { NewPoll } from './api';

export const emptyPoll = (): NewPoll => ({
  options: ['', ''],
  multiple: false,
  expiresIn: 86_400,
});

/** Lista para publicarse: al menos dos opciones y sin repetir. */
export function completePoll(poll: NewPoll) {
  const options = poll.options.map((option) => option.trim()).filter(Boolean);
  return options.length >= 2 && new Set(options).size === options.length;
}
