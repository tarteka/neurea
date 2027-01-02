import { type KeyboardEvent, type SubmitEvent, useId, useRef, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { Icon, type IconName } from '../../shared/components/Icon';
import { Picker } from '../../shared/components/Picker';
import { ErrorMessage } from '../../shared/components/Status';
import { EmojiPicker } from '../../shared/emoji/EmojiPicker';
import { insertAt } from '../../shared/emoji/insert';
import { useInstance } from '../../shared/instance';
import { WarningField } from './ContentMarks';
import { createPost, type NewPoll, type Post, type Visibility } from './api';
import { FormatButton } from './FormatButton';
import { rememberFormat, savedFormat } from './format';
import { MentionTextarea } from './MentionTextarea';
import { AttachButton, MediaPreviews } from './MediaPicker';
import { type PickedFile, releasePreviews } from './picked-file';
import { completePoll, emptyPoll } from './poll-draft';
import { PollFields } from './PollFields';
import { VISIBILITY_LABELS } from './visibility';
import { t } from '../../shared/i18n';

const VISIBILITY_ICONS: Record<Visibility, IconName> = {
  public: 'globe',
  unlisted: 'eyeOff',
  followers: 'users',
  direct: 'mail',
};

interface PostComposerProps {
  onPublished(post: Post): void;
  inReplyToId?: string;
  inReplyToRemoteId?: string;
  quoteId?: string;
  quoteRemoteId?: string;
  defaultVisibility?: Visibility;
  /** Texto con el que empieza: a quién se menciona. */
  initialContent?: string;
}

export function PostComposer(props: PostComposerProps) {
  const { onPublished, inReplyToId, inReplyToRemoteId, quoteId, quoteRemoteId } = props;
  const quoting = Boolean(quoteId ?? quoteRemoteId);
  const reply = Boolean(inReplyToId ?? inReplyToRemoteId);
  const initial = props.defaultVisibility ?? 'public';
  const id = useId();
  const { maxPostLength } = useInstance();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState(props.initialContent ?? '');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [poll, setPoll] = useState<NewPoll | null>(null);
  const [visibility, setVisibility] = useState<Visibility>(initial);
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState(savedFormat);
  const [warning, setWarning] = useState('');
  const [sensitive, setSensitive] = useState(false);
  // Reinicia el aviso de contenido al publicar.
  const [round, setRound] = useState(0);
  const [error, setError] = useState('');
  // Igual que el servidor: caracteres, no unidades UTF-16.
  const length = [...content.trim()].length;
  // Una encuesta necesita su pregunta.
  const filled = poll ? length > 0 && completePoll(poll) : length > 0 || files.length > 0;
  const canPublish = filled && length <= maxPostLength && !busy;

  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      // El texto se conserva para reintentar.
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event?: SubmitEvent) {
    event?.preventDefault();
    if (!canPublish) return;
    await attempt(async () => {
      onPublished(
        await createPost({
          content,
          format,
          inReplyToId,
          inReplyToRemoteId,
          quoteId,
          quoteRemoteId,
          visibility,
          contentWarning: warning.trim() || undefined,
          sensitive: sensitive && files.length > 0,
          media: files.map(({ id, description }) => ({ id, description })),
          poll: poll ?? undefined,
        }),
      );
      setContent('');
      releasePreviews(files);
      setFiles([]);
      setPoll(null);
      setWarning('');
      setSensitive(false);
      setRound((value) => value + 1);
    });
  }

  function shortcut(event: KeyboardEvent) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void submit();
  }

  const counter = `${id}-count`;
  return (
    <form className="card stack composer" onSubmit={submit}>
      <Picker<Visibility>
        label={t('post.whoSees')}
        value={visibility}
        choices={(Object.keys(VISIBILITY_ICONS) as Visibility[])
          // Un mensaje directo no puede citar.
          .filter((value) => !quoting || value !== 'direct')
          .map((value) => ({
            value,
            name: VISIBILITY_LABELS[value],
            mark: <Icon name={VISIBILITY_ICONS[value]} />,
          }))}
        onPick={setVisibility}
      />
      <WarningField key={round} value={warning} onChange={setWarning} />
      <label htmlFor={id} className="sr-only">
        {reply ? t('post.yourReply') : quoting ? t('post.yourQuote') : t('post.thinking')}
      </label>
      <MentionTextarea
        ref={textRef}
        id={id}
        rows={3}
        placeholder={
          reply
            ? t('post.writeReply')
            : quoting
              ? t('post.yourQuote')
              : t('post.thinking')
        }
        value={content}
        onChange={setContent}
        onKeyDown={shortcut}
        aria-describedby={counter}
      />
      <MediaPreviews
        files={files}
        onChange={setFiles}
        sensitive={sensitive}
        forced={warning.trim() !== ''}
        onSensitive={setSensitive}
      />
      {poll && <PollFields value={poll} onChange={setPoll} />}
      {visibility === 'direct' && (
        <p className="note">
          <Icon name="mail" />
          {t('post.directNote')}
        </p>
      )}
      {error && <ErrorMessage message={error} />}
      <div className="composer-bar">
        <AttachButton
          count={files.length}
          onChange={setFiles}
          disabled={busy || poll !== null}
          run={attempt}
        />
        <button
          type="button"
          className={poll ? 'action active' : 'action'}
          aria-label={poll ? t('poll.remove') : t('poll.add')}
          title={poll ? t('poll.remove') : t('poll.add')}
          aria-pressed={poll !== null}
          disabled={files.length > 0}
          onClick={() => setPoll(poll ? null : emptyPoll())}
        >
          <Icon name="poll" />
        </button>
        <EmojiPicker
          onPick={(emoji) => setContent(insertAt(textRef.current, content, emoji))}
        />
        <FormatButton
          value={format}
          onChange={(next) => {
            setFormat(next);
            rememberFormat(next);
          }}
        />
        <span
          id={counter}
          className={length > maxPostLength ? 'counter over' : 'counter'}
        >
          {length}/{maxPostLength}
        </span>
        <button className="primary" type="submit" disabled={!canPublish}>
          {reply ? t('post.reply') : t('post.publish')}
        </button>
      </div>
    </form>
  );
}
