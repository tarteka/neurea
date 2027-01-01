import type { PostFormat } from './api';

export function FormatButton(props: {
  value: PostFormat;
  onChange(value: PostFormat): void;
}) {
  const active = props.value === 'markdown';
  return (
    <button
      type="button"
      className="format"
      aria-pressed={active}
      title={active ? 'Escribiendo en Markdown' : 'Escribir en Markdown'}
      onClick={() => props.onChange(active ? 'plain' : 'markdown')}
    >
      Markdown
    </button>
  );
}
