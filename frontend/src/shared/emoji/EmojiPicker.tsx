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

interface Group {
  name: string;
  /** `url` solo en los propios. */
  items: { value: string; url?: string }[];
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function EmojiPicker({ onPick, target }: EmojiPickerProps) {
  const { emojis } = useEmojis();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(0);
  const label = target ?? t('emoji.title2');

  function pick(emoji: string) {
    onPick(emoji);
    setOpen(false);
    setQuery('');
  }

  /** Los propios por categoría y después los de Unicode. */
  function groups(): Group[] {
    const own = new Map<string, Group['items']>();
    for (const { shortcode, url, category } of emojis) {
      const name = category || t('emoji.local');
      if (!own.has(name)) own.set(name, []);
      own.get(name)!.push({ value: `:${shortcode}:`, url });
    }
    return [
      ...[...own].map(([name, items]) => ({ name, items })),
      ...UNICODE_EMOJIS.map(({ name, items }) => ({
        name,
        items: items.map((value) => ({ value })),
      })),
    ];
  }

  function shown(all: Group[]): Group[] {
    const wanted = fold(query.trim());
    if (!wanted) return [all[tab] ?? all[0]!];
    // Se busca en el nombre de los propios y en el de cada grupo.
    return all
      .map(({ name, items }) => ({
        name,
        items: fold(name).includes(wanted)
          ? items
          : items.filter((item) => item.url && fold(item.value).includes(wanted)),
      }))
      .filter((group) => group.items.length > 0);
  }

  const all = open ? groups() : [];
  const visible = open ? shown(all) : [];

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
          <input
            type="search"
            aria-label={t('emoji.search')}
            placeholder={t('emoji.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            // Intro no debe enviar el formulario que rodea al selector.
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          />
          {!query.trim() && (
            <div className="emoji-tabs">
              {all.map((group, i) => (
                <button
                  key={group.name}
                  type="button"
                  aria-label={group.name}
                  title={group.name}
                  aria-pressed={group === visible[0]}
                  onClick={() => setTab(i)}
                >
                  <Mark item={group.items[0]!} />
                </button>
              ))}
            </div>
          )}
          <div className="emoji-grid">
            {visible.map((group) => (
              <div key={group.name}>
                <p>{group.name}</p>
                <div>
                  {group.items.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      {...(item.url && {
                        'aria-label': item.value,
                        title: item.value,
                      })}
                      onClick={() => pick(item.value)}
                    >
                      <Mark item={item} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {visible.length === 0 && <p>{t('emoji.noMatch')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function Mark({ item }: { item: Group['items'][number] }) {
  return item.url ? (
    <img className="emoji" src={item.url} alt="" loading="lazy" />
  ) : (
    item.value
  );
}
