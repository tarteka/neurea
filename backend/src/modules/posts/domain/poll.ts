import { InvalidInputError } from '../../../shared/domain/errors.ts';

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;
export const OPTION_MAX_LENGTH = 50;
/** Duraciones admitidas, en segundos: de cinco minutos a un mes. */
export const MIN_DURATION = 5 * 60;
export const MAX_DURATION = 30 * 86_400;

/** La encuesta de una publicación propia. Los votos van aparte. */
export interface PollDefinition {
  options: string[];
  multiple: boolean;
  /** En ISO 8601. */
  expiresAt: string;
}

/** La de una publicación ajena, con los totales que dice su servidor. */
export interface RemotePoll {
  options: { name: string; votes: number }[];
  multiple: boolean;
  expiresAt: string | null;
  closed: boolean;
  voters: number | null;
}

export interface PollResults {
  /** Votos de cada opción, en su orden. */
  votes: number[];
  voters: number;
}

export interface PollVoteRepository {
  /**
   * False si no cuenta: ya había votado esa opción o, sin varias respuestas,
   * cualquiera.
   */
  add(
    postId: string,
    actorUri: string,
    option: number,
    multiple: boolean,
  ): Promise<boolean>;
  results(polls: { id: string; options: number }[]): Promise<Map<string, PollResults>>;
  voters(postId: string): Promise<string[]>;
  /** Publicaciones propias cuyos resultados no se han enviado, o recién cerradas. */
  pending(now: Date): Promise<string[]>;
  sent(postId: string, at: Date): Promise<void>;
}

export const isClosed = (poll: { expiresAt: string | null }, now = new Date()) =>
  poll.expiresAt !== null && new Date(poll.expiresAt) <= now;

export interface NewPollInput {
  options: string[];
  multiple?: boolean | undefined;
  /** Segundos. */
  expiresIn: number;
}

export function newPoll(input: NewPollInput, now = new Date()): PollDefinition {
  const options = input.options
    .map((option) => option.normalize('NFC').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const invalid =
    options.length < MIN_OPTIONS ||
    options.length > MAX_OPTIONS ||
    new Set(options).size !== options.length ||
    options.some((o) => [...o].length > OPTION_MAX_LENGTH || /\p{Cc}/u.test(o));
  if (invalid) {
    throw new InvalidInputError(
      `Una encuesta lleva de ${MIN_OPTIONS} a ${MAX_OPTIONS} opciones distintas, de hasta ${OPTION_MAX_LENGTH} caracteres.`,
      'poll_options',
      { min: MIN_OPTIONS, max: MAX_OPTIONS, length: OPTION_MAX_LENGTH },
    );
  }
  const { expiresIn } = input;
  if (!(expiresIn >= MIN_DURATION && expiresIn <= MAX_DURATION)) {
    throw new InvalidInputError('La duración no es válida.', 'poll_duration');
  }
  const expiresAt = new Date(now.getTime() + expiresIn * 1000).toISOString();
  return { options, multiple: input.multiple ?? false, expiresAt };
}
