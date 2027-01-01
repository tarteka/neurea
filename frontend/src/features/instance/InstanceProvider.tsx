import { type ReactNode, useContext, useEffect, useState } from 'react';
import { DEFAULT_LOGO, type Instance, InstanceContext } from '../../shared/instance';
import { getInstance } from './api';

export function InstanceProvider({ children }: { children: ReactNode }) {
  const defaults = useContext(InstanceContext);
  const [instance, setInstance] = useState<Instance>(defaults);

  useEffect(() => {
    const controller = new AbortController();
    // Sin estos datos la web funciona igual, con los de fábrica.
    getInstance(controller.signal).then(
      (data) => setInstance((current) => ({ ...current, ...data })),
      () => {},
    );
    return () => controller.abort();
  }, []);

  // El icono de la pestaña y el de iOS siguen al logotipo.
  useEffect(() => {
    const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (touch) {
      touch.href = instance.logoUrl
        ? `/api/instance/icons/icon-maskable?${instance.logoUrl.split('?')[1]}`
        : '/icon-maskable.png';
    }
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) return;
    icon.href = instance.logoUrl ?? DEFAULT_LOGO;
    icon.type = instance.logoUrl ? 'image/webp' : 'image/svg+xml';
  }, [instance.logoUrl]);

  return (
    <InstanceContext value={{ ...instance, update: setInstance }}>
      {children}
    </InstanceContext>
  );
}
