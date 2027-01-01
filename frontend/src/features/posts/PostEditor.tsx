import { type SubmitEvent, useId, useRef, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { EmojiPicker } from '../../shared/emoji/EmojiPicker';
import { insertAt } from '../../shared/emoji/insert';
import { useInstance } from '../../shared/instance';
import { WarningField } from './ContentMarks';
import { editPost, type Post } from './api';
import { FormatButton } from './FormatButton';
import { MentionTextarea } from './MentionTextarea';
import { AttachButton, MediaPreviews } from './MediaPicker';
import type { PickedFile } from './picked-file';
import { t } from '../../shared/i18n';

interface PostEditorProps {
  post: Post;
  onSaved(post: Post): void;
  onCancel(): void;
}

export function PostEditor({ post, onSaved, onCancel }: PostEditorProps) {
  const id = useId();
  const { maxPostLength } = useInstance();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState(post.content);
  const [files, setFiles] = useState<PickedFile[]>(() =>
    post.attachments.map((file, i) => ({
      id: file.id,
      name: t('post.file', { n: i + 1 }),
      description: file.description,
      mediaType: file.mediaType ?? 'image/webp',
      previewUrl: file.url,
    })),
  );
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState(post.format);
  const [warning, setWarning] = useState(post.contentWarning ?? '');
  const [sensitive, setSensitive] = useState(post.sensitive);
  const [error, setError] = useState('');
  const length = [...content.trim()].length;
  const valid = (length > 0 || files.length > 0) && length <= maxPostLength;

  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const media = files.map(({ id, description }) => ({ id, description }));
    const marks = { contentWarning: warning.trim() || null, sensitive, format };
    await attempt(async () => onSaved(await editPost(post.id, content, media, marks)));
  }

  return (
    <form className="stack composer" onSubmit={save}>
      <WarningField value={warning} onChange={setWarning} />
      <label htmlFor={id} className="sr-only">
        {t('post.editLabel')}
      </label>
      <MentionTextarea
        ref={textRef}
        id={id}
        rows={3}
        value={content}
        onChange={setContent}
      />
      <MediaPreviews
        files={files}
        onChange={setFiles}
        sensitive={sensitive}
        forced={warning.trim() !== ''}
        onSensitive={setSensitive}
      />
      {error && <ErrorMessage message={error} />}
      <div className="composer-bar">
        {/* Una encuesta no lleva archivos. */}
        {!post.poll && (
          <AttachButton
            count={files.length}
            onChange={setFiles}
            disabled={busy}
            run={attempt}
          />
        )}
        <EmojiPicker
          onPick={(emoji) => setContent(insertAt(textRef.current, content, emoji))}
        />
        <FormatButton value={format} onChange={setFormat} />
        <span className={length > maxPostLength ? 'counter over' : 'counter'}>
          {length}/{maxPostLength}
        </span>
        <button type="button" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button className="primary" type="submit" disabled={!valid || busy}>
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}
