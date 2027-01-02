import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useSession } from '../session/session-context';
import { HoverCard } from './AccountHover';
import { searchAccount } from './api';
import { CLOSE_AFTER, OPEN_AFTER } from './hover-delays';
import { mentionedHandle } from './mentioned-handle';

interface Shown {
  id: string;
  top: number;
  left: number;
}

/**
 * La misma tarjeta que al pasar por el autor, al quedarse sobre una @mención del
 * texto. Si no se encuentra la cuenta, no sale nada.
 */
export function MentionHover({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // La mención sobre la que está el ratón: una respuesta tardía de otra no cuenta.
  const over = useRef<Element | null>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function close() {
    clearTimeout(timer.current);
    over.current = null;
    timer.current = setTimeout(() => setShown(null), CLOSE_AFTER);
  }

  function enter(link: Element, handle: string) {
    clearTimeout(timer.current);
    over.current = link;
    timer.current = setTimeout(() => {
      searchAccount(handle).then(
        ({ id }) => {
          if (over.current !== link) return;
          const from = box.current!.getBoundingClientRect();
          const at = link.getBoundingClientRect();
          setShown({ id, top: at.bottom - from.top, left: at.left - from.left });
        },
        () => {},
      );
    }, OPEN_AFTER);
  }

  if (status !== 'authenticated') return children;
  return (
    <div
      ref={box}
      className="mention-hover"
      onPointerOver={(event) => {
        if (event.pointerType !== 'mouse') return;
        const target = event.target as Element;
        // Dentro de la tarjeta no se cierra.
        if (target.closest('.hover-card')) return clearTimeout(timer.current);
        const link = target.closest('a');
        const handle = link && mentionedHandle(link);
        if (link && handle) {
          if (link !== over.current) enter(link, handle);
        } else if (over.current || shown) close();
      }}
      onPointerLeave={close}
    >
      {children}
      {shown && (
        <HoverCard
          key={shown.id}
          id={shown.id}
          style={{
            top: shown.top,
            left: `min(${shown.left}px, 100% - min(19rem, 80vw))`,
          }}
          onClose={() => setShown(null)}
        />
      )}
    </div>
  );
}
