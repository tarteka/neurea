import { BotTag } from '../../shared/components/BotTag';
import { Emojified } from '../../shared/emoji/Emojified';
import {
  type ComponentProps,
  type KeyboardEvent,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Avatar } from '../../shared/components/Avatar';
import { type Account, listConnections } from '../accounts/api';

import { language } from '../../shared/i18n';
import { t } from '../../shared/i18n';

const MAX = 6;
/** Una mención a medio escribir justo antes del cursor. */
const TYPING = /(?<=^|[\s(])@([\p{L}\p{N}_.-]*(?:@[\p{L}\p{N}.-]*)?)$/u;

interface Props extends Omit<ComponentProps<'textarea'>, 'onChange' | 'ref' | 'value'> {
  ref: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange(value: string): void;
}

/** Cuadro de texto que, al escribir `@`, sugiere a quien se sigue o te sigue. */
export function MentionTextarea({ ref, value, onChange, onKeyDown, ...rest }: Props) {
  const list = useId();
  const [caret, setCaret] = useState(0);
  const [contacts, setContacts] = useState<Account[]>([]);
  const [active, setActive] = useState(0);
  // Con Esc se cierra hasta que se escriba algo más.
  const [closed, setClosed] = useState(false);
  const asked = useRef(false);
  const moveTo = useRef<number | null>(null);

  const typed = TYPING.exec(value.slice(0, caret));
  const query = typed?.[1]?.toLocaleLowerCase(language);
  const matches =
    query === undefined || closed
      ? []
      : contacts
          .filter(
            ({ handle, displayName }) =>
              handle.toLocaleLowerCase(language).startsWith(query) ||
              displayName.toLocaleLowerCase(language).includes(query),
          )
          .slice(0, MAX);
  const chosen = Math.min(active, matches.length - 1);

  useLayoutEffect(() => {
    if (moveTo.current === null) return;
    ref.current?.setSelectionRange(moveTo.current, moveTo.current);
    moveTo.current = null;
  }, [value, ref]);

  function load() {
    if (asked.current) return;
    asked.current = true;
    const { signal } = new AbortController();
    Promise.all([
      listConnections('following', signal),
      listConnections('followers', signal),
    ]).then(
      (lists) => {
        const all = lists.flatMap((result) => result.items);
        setContacts([...new Map(all.map((account) => [account.id, account])).values()]);
      },
      // Sin sugerencias se escribe igual; se volverá a intentar.
      () => {
        asked.current = false;
      },
    );
  }

  function follow(field: HTMLTextAreaElement) {
    const at = field.selectionStart;
    setCaret(at);
    if (TYPING.test(field.value.slice(0, at))) load();
  }

  function pick(account: Account) {
    const before = value.slice(0, caret).replace(TYPING, `@${account.handle} `);
    moveTo.current = before.length;
    setCaret(before.length);
    onChange(before + value.slice(caret).replace(/^ /, ''));
    ref.current?.focus();
  }

  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Ctrl + Enter sigue publicando.
    if (matches.length && !event.ctrlKey && !event.metaKey) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        setActive((chosen + step + matches.length) % matches.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pick(matches[chosen]!);
        return;
      }
      if (event.key === 'Escape') {
        // Que no cierre también el diálogo.
        event.preventDefault();
        event.stopPropagation();
        setClosed(true);
        return;
      }
    }
    onKeyDown?.(event);
  }

  return (
    <>
      <textarea
        {...rest}
        ref={ref}
        value={value}
        aria-autocomplete="list"
        aria-controls={matches.length ? list : undefined}
        aria-activedescendant={matches.length ? `${list}-${chosen}` : undefined}
        onChange={(event) => {
          setClosed(false);
          setActive(0);
          onChange(event.target.value);
          follow(event.target);
        }}
        onSelect={(event) => follow(event.currentTarget)}
        onKeyDown={keys}
      />
      {matches.length > 0 && (
        <ul
          id={list}
          className="mentions-list"
          role="listbox"
          aria-label={t('post.contacts')}
        >
          {matches.map((account, i) => (
            <li
              key={account.id}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === chosen}
              // Sin quitar el foco del texto.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(account)}
            >
              <Avatar
                url={account.avatarUrl}
                name={account.displayName || account.handle}
              />
              <span>
                <strong>
                  <Emojified
                    text={account.displayName || account.handle}
                    emojis={account.emojis ?? []}
                  />
                </strong>
                <span className="muted">@{account.handle}</span>
                <BotTag bot={account.bot} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
