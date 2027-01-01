import { useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import { t } from '../../shared/i18n';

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
        {t('post.addWarning')}
      </button>
    );
  }
  return (
    <div className="warning-field">
      <Icon name="warning" />
      <input
        aria-label={t('post.warning')}
        value={value}
        maxLength={WARNING_MAX_LENGTH}
        placeholder={t('post.warningPlaceholder')}
        // Lo acaba de pedir: puede escribir ya.
        autoFocus
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        className="action"
        aria-label={t('post.removeWarning')}
        title={t('post.removeWarning')}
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
