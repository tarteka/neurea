import { useEffect, useState } from 'react';
import { toTop } from '../scroll';
import { Icon } from './Icon';

/** Lo que hay que bajar para que aparezca: poco, para que salga también en las
 * páginas cortas. */
const FROM = 80;

export function ToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => setVisible(window.scrollY > FROM);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  if (!visible) return null;
  return (
    <button
      type="button"
      className="to-top"
      aria-label="Volver arriba"
      title="Volver arriba"
      onClick={toTop}
    >
      <Icon name="up" />
    </button>
  );
}
