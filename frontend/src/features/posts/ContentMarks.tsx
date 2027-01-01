import { useState } from 'react';
import { Icon } from '../../shared/components/Icon';

export const WARNING_MAX_LENGTH = 200;

interface WarningFieldProps {
  value: string;
  onChange(text: string): void;
}

/** Aviso de contenido: escondido hasta que se pide. */
export function WarningField({ value, onChange }: WarningFieldProps) {
  const [open, setOpen] = useState(value !== '');

  if (!open) {
    return (
      <button type="button" className="add-warning" onClick={() => setOpen(true)}>
        <Icon name="plus" />
        Añadir aviso de contenido
      </button>
    );
  }
  return (
    <div className="warning-field">
      <Icon name="warning" />
      <input
        aria-label="Aviso de contenido"
        value={value}
        maxLength={WARNING_MAX_LENGTH}
        placeholder="Aviso: se lee antes de desplegar la publicación"
        // Lo acaba de pedir: puede escribir ya.
        autoFocus
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        className="action"
        aria-label="Quitar el aviso"
        title="Quitar el aviso"
        onClick={() => {
          // Al cerrarlo no debe quedar un aviso escondido.
          onChange('');
          setOpen(false);
        }}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
