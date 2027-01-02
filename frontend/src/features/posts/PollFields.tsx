import { Picker } from '../../shared/components/Picker';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';
import type { NewPoll } from './api';

const MAX_OPTIONS = 4;
const DURATIONS = [
  [300, t('poll.duration.5m')],
  [1800, t('poll.duration.30m')],
  [3600, t('poll.duration.1h')],
  [21_600, t('poll.duration.6h')],
  [86_400, t('poll.duration.1d')],
  [259_200, t('poll.duration.3d')],
  [604_800, t('poll.duration.7d')],
] as const;

export function PollFields(props: { value: NewPoll; onChange(value: NewPoll): void }) {
  const { value, onChange } = props;
  const { options } = value;
  const replace = (next: string[]) => onChange({ ...value, options: next });

  return (
    <fieldset className="poll-fields">
      <legend className="sr-only">{t('poll.title')}</legend>
      {options.map((option, i) => (
        <div key={i}>
          <input
            type="text"
            maxLength={50}
            aria-label={t('poll.option', { n: i + 1 })}
            placeholder={t('poll.option', { n: i + 1 })}
            value={option}
            onChange={(event) =>
              replace(options.map((old, j) => (j === i ? event.target.value : old)))
            }
          />
          {options.length > 2 && (
            <button
              type="button"
              className="action"
              aria-label={t('poll.removeOption', { n: i + 1 })}
              title={t('common.remove')}
              onClick={() => replace(options.filter((_, j) => j !== i))}
            >
              <Icon name="trash" />
            </button>
          )}
        </div>
      ))}
      <div className="poll-settings">
        {options.length < MAX_OPTIONS && (
          <button type="button" onClick={() => replace([...options, ''])}>
            <Icon name="plus" /> {t('poll.addOption')}
          </button>
        )}
        <span className="poll-duration">
          {t('poll.lasts')}
          <Picker
            label={t('poll.lasts')}
            value={value.expiresIn}
            choices={DURATIONS.map(([seconds, name]) => ({
              value: seconds,
              name,
              mark: null,
            }))}
            onPick={(expiresIn) => onChange({ ...value, expiresIn })}
          />
        </span>
        <label className="choice">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={value.multiple}
            onChange={(event) => onChange({ ...value, multiple: event.target.checked })}
          />
          {t('poll.multiple')}
        </label>
      </div>
    </fieldset>
  );
}
