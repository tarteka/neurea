import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Icon, type IconName } from './Icon';

export interface Tab {
  id: string;
  label: string;
  icon?: IconName;
  /** Solo se muestra si es mayor que cero. */
  count?: number;
  content: ReactNode;
}

interface TabsProps {
  label: string;
  /** La primera es la que se abre sin `?tab=`. */
  tabs: Tab[];
  /** Monta todas desde el principio, no solo al visitarlas. */
  eager?: boolean;
  /** Secciones dentro de otra pestaña: van como botones, en `?seccion=`. */
  sub?: boolean;
}

/**
 * La pestaña va en la dirección para poder enlazarla. Las ya visitadas siguen
 * montadas, así no se pierde lo escrito al cambiar.
 */
export function Tabs({ label, tabs, eager = false, sub = false }: TabsProps) {
  const param = sub ? 'seccion' : 'tab';
  const id = useId();
  const [params, setParams] = useSearchParams();
  const wanted = params.get(param);
  const active = tabs.find((tab) => tab.id === wanted)?.id ?? tabs[0]!.id;
  const [visited, setVisited] = useState(() => new Set([active]));
  if (!visited.has(active)) setVisited(new Set(visited).add(active));

  const select = (tab: Tab) => {
    // Una pestaña principal empieza por su primera sección.
    const next = new URLSearchParams(sub ? params : undefined);
    if (tab === tabs[0]) next.delete(param);
    else next.set(param, tab.id);
    setParams(next, { replace: true });
  };

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = tabs.findIndex((tab) => tab.id === active);
    const next = tabs[(at + step + tabs.length) % tabs.length]!;
    select(next);
    document.getElementById(`${id}-${next.id}`)?.focus();
  }

  return (
    <>
      <div
        className={sub ? 'subtabs' : 'tabs'}
        role="tablist"
        aria-label={label}
        onKeyDown={move}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`${id}-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === active}
            aria-controls={`${id}-${tab.id}-panel`}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => select(tab)}
          >
            {tab.icon && <Icon name={tab.icon} />}
            <span>{tab.label}</span>
            {!!tab.count && <span className="tab-count">{tab.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${id}-${tab.id}-panel`}
          className="tab-panel"
          role="tabpanel"
          aria-labelledby={`${id}-${tab.id}`}
          hidden={tab.id !== active}
        >
          {(eager || visited.has(tab.id)) && tab.content}
        </div>
      ))}
    </>
  );
}
