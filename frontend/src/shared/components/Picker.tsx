import { type ReactNode, useId, useRef, useState } from 'react';

export interface Choice<T> {
  value: T;
  name: string;
  /** Icono, bandera o muestra de color, si la tiene. */
  mark: ReactNode;
}

interface PickerProps<T> {
  label: string;
  value: T;
  choices: Choice<T>[];
  /** En el botón, si no es la marca de la opción elegida. */
  mark?: ReactNode;
  onPick(value: T): void;
}

/** Lista desplegable propia: la del navegador no puede mostrar imágenes. */
export function Picker<T>({ label, value, choices, mark, onPick }: PickerProps<T>) {
  const list = useId();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  /** El foco vuelve al botón: la opción que lo tenía desaparece. */
  function close() {
    setOpen(false);
    toggle.current?.focus();
  }
  const chosen = choices.find((choice) => choice.value === value);

  return (
    <div
      className="picker"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        // Cierra la lista, no el diálogo que la contenga.
        event.preventDefault();
        close();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={list}
        onClick={() => setOpen(!open)}
      >
        {mark ?? chosen?.mark}
        <span className="sr-only">{label}: </span>
        {chosen?.name}
      </button>
      {open && (
        <ul id={list}>
          {choices.map((choice) => (
            <li key={String(choice.value)}>
              <button
                type="button"
                aria-current={choice.value === value}
                onClick={() => {
                  close();
                  if (choice.value !== value) onPick(choice.value);
                }}
              >
                {choice.mark}
                {choice.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
