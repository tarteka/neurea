import type { PostFormat } from './api';
import { t } from '../../shared/i18n';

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
      title={active ? t('post.writingMarkdown') : t('post.writeMarkdown')}
      onClick={() => props.onChange(active ? 'plain' : 'markdown')}
    >
      Markdown
    </button>
  );
}
