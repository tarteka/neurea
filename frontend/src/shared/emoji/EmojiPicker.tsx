import { useState } from 'react';
import { Icon } from '../components/Icon';
import { useEmojis } from './context';
import { UNICODE_EMOJIS } from './unicode';
import { t } from '../i18n';

interface EmojiPickerProps {
  onPick(emoji: string): void;
  /** Qué se está rellenando, para distinguir varios selectores. */
  target?: string;
}

export function EmojiPicker({ onPick, target }: EmojiPickerProps) {
  const { emojis } = useEmojis();
  const [open, setOpen] = useState(false);
  const label = target ?? t('emoji.title2');

  function pick(emoji: string) {
    onPick(emoji);
    setOpen(false);
  }

  return (
    <div
      className="emoji-picker"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          event.preventDefault();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="emoji-toggle"
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="smile" />
      </button>
      {open && (
        <div className="emoji-panel" role="group" aria-label={label}>
          {emojis.length > 0 && (
            <>
              <p>{t('emoji.local')}</p>
              <div>
                {emojis.map((emoji) => {
                  const code = `:${emoji.shortcode}:`;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-label={code}
                      title={code}
                      onClick={() => pick(code)}
                    >
                      <img className="emoji" src={emoji.url} alt="" />
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {UNICODE_EMOJIS.map((group) => (
            <div key={group.name}>
              <p>{group.name}</p>
              <div>
                {group.items.map((emoji) => (
                  <button key={emoji} type="button" onClick={() => pick(emoji)}>
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
