import { Fragment } from 'react';
import { type CustomEmoji, useEmojis } from './context';

// La misma regla que el servidor.
const SHORTCODE = /(?<![\p{L}\p{N}:])(:[A-Za-z0-9_]{2,32}:)(?![\p{L}\p{N}:])/u;

/**
 * Texto con sus emoticonos. Sin `emojis` son los propios; en lo de otro servidor
 * se pasan los suyos, para que sus nombres no tomen nuestras imágenes.
 */
export function Emojified(props: { text: string; emojis?: CustomEmoji[] | undefined }) {
  const own = useEmojis().emojis;
  const emojis = props.emojis ?? own;
  return props.text.split(SHORTCODE).map((part, i) => {
    const emoji = i % 2 && emojis.find((e) => `:${e.shortcode}:` === part);
    return emoji ? (
      <img
        key={i}
        className="emoji"
        src={emoji.url}
        alt={part}
        title={part}
        referrerPolicy="no-referrer"
      />
    ) : (
      <Fragment key={i}>{part}</Fragment>
    );
  });
}
