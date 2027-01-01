import { type SubmitEvent, useId, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { formatDate } from '../../shared/format';
import { t } from '../../shared/i18n';
import type { Poll } from './api';
import { Emojified } from '../../shared/emoji/Emojified';
import type { CustomEmoji } from '../../shared/emoji/context';

interface PollViewProps {
  poll: Poll;
  /** Sin indicarlo solo se ven los resultados: la encuesta es propia. */
  onVote?: (choices: number[]) => Promise<void>;
  /** Los de su servidor; sin ellos, los propios. */
  emojis?: CustomEmoji[] | undefined;
}

export function PollView({ poll, onVote, emojis }: PollViewProps) {
  const name = useId();
  const [voted, setVoted] = useState<number[] | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [peeking, setPeeking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mine = voted ?? poll.ownVotes;
  const voting = onVote && !poll.closed && !mine && !peeking;

  // El voto recién enviado todavía no viene en los datos: se suma aquí.
  const added = voted && !poll.ownVotes ? voted : [];
  const options = poll.options.map((option, i) =>
    added.includes(i) ? { ...option, votes: option.votes + 1 } : option,
  );
  const voters = poll.voters === null ? null : poll.voters + (added.length > 0 ? 1 : 0);

  // Con varias respuestas el porcentaje es sobre quienes han votado.
  const cast = options.reduce((sum, option) => sum + option.votes, 0);
  const total = (poll.multiple && voters) || cast;
  const percent = (votes: number) => (total ? Math.round((votes / total) * 100) : 0);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!onVote || !chosen.length) return;
    setBusy(true);
    setError('');
    try {
      await onVote(chosen);
      setVoted(chosen);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function choose(index: number, checked: boolean) {
    if (!poll.multiple) return setChosen([index]);
    setChosen((all) => (checked ? [...all, index] : all.filter((i) => i !== index)));
  }

  const footer = [
    voters === null
      ? t('poll.votes', { count: cast })
      : t('poll.voters', { count: voters }),
    poll.closed
      ? t('poll.closed')
      : poll.expiresAt && t('poll.ends', { date: formatDate(poll.expiresAt) }),
  ].filter(Boolean);

  return (
    <form className="poll" onSubmit={submit}>
      <ul>
        {options.map((option, i) => (
          <li key={i}>
            {voting ? (
              <label>
                <input
                  type={poll.multiple ? 'checkbox' : 'radio'}
                  name={name}
                  checked={chosen.includes(i)}
                  onChange={(event) => choose(i, event.target.checked)}
                />
                <Emojified text={option.name} emojis={emojis} />
              </label>
            ) : (
              <span className="poll-result">
                <span
                  className="poll-bar"
                  style={{ width: `${percent(option.votes)}%` }}
                />
                <strong>{percent(option.votes)} %</strong>
                <span>
                  <Emojified text={option.name} emojis={emojis} />
                  {mine?.includes(i) && ` ✓ ${t('poll.yourVote')}`}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="muted">
        {onVote && !poll.closed && !mine && (
          <>
            {!peeking && (
              <button className="primary" type="submit" disabled={busy || !chosen.length}>
                {t('poll.vote')}
              </button>
            )}
            <button type="button" onClick={() => setPeeking(!peeking)}>
              {peeking ? t('poll.backToVote') : t('poll.results')}
            </button>
          </>
        )}
        <span>{footer.join(' · ')}</span>
      </p>
      {error && <ErrorMessage message={error} />}
    </form>
  );
}
