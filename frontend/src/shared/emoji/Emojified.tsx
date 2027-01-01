import { Fragment } from 'react';
import { useEmojis } from './context';

// La misma regla que el servidor. Solo para textos propios: los nombres de otros
// servidores no deben tomar nuestras imágenes.
const SHORTCODE = /(?<![\p{L}\p{N}:])(:[A-Za-z0-9_]{2,32}:)(?![\p{L}\p{N}:])/u;

export function Emojified({ text }: { text: string }) {
  const { emojis } = useEmojis();
  return text.split(SHORTCODE).map((part, i) => {
    const emoji = i % 2 && emojis.find((e) => `:${e.shortcode}:` === part);
    return emoji ? (
      <img key={i} className="emoji" src={emoji.url} alt={part} title={part} />
    ) : (
      <Fragment key={i}>{part}</Fragment>
    );
  });
}
