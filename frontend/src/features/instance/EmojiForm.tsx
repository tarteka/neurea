import { type SubmitEvent, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { ErrorMessage } from '../../shared/components/Status';
import { removeEmoji, uploadEmoji } from '../../shared/emoji/api';
import { MAX_FILES, readCollection } from '../../shared/emoji/collection';
import { useEmojis } from '../../shared/emoji/context';
import { t } from '../../shared/i18n';

export function EmojiForm() {
  const { emojis, update } = useEmojis();
  const categories = [...new Set(emojis.map((emoji) => emoji.category))].filter(Boolean);

  return (
    <>
      <SingleEmoji />
      <EmojiCollection />
      <datalist id="emoji-categories">
        {categories.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {emojis.length > 0 && (
        <ul className="emoji-list card">
          {emojis.map((emoji) => (
            <li key={emoji.shortcode}>
              <img className="emoji" src={emoji.url} alt="" loading="lazy" />
              <code>:{emoji.shortcode}:</code>
              {emoji.category && <span className="muted">{emoji.category}</span>}
              <ConfirmButton
                label={t('common.remove')}
                question={t('emoji.removeQuestion')}
                onConfirm={async () => update((await removeEmoji(emoji.shortcode)).items)}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CategoryField(props: { value: string; onChange(value: string): void }) {
  return (
    <label>
      {t('emoji.category')}
      <input
        value={props.value}
        maxLength={40}
        list="emoji-categories"
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

function SingleEmoji() {
  const { update } = useEmojis();
  const [shortcode, setShortcode] = useState('');
  const [category, setCategory] = useState('');
  const [file, setFile] = useState<File | null>(null);
  // Vacía el campo de archivo tras subir.
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      update((await uploadEmoji(shortcode, file, category.trim())).items);
      setShortcode('');
      setFile(null);
      setRound((value) => value + 1);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="emoji-title">
      <h2 id="emoji-title">{t('emoji.title')}</h2>
      <p className="muted">{t('emoji.intro')}</p>
      <label>
        {t('emoji.name')}
        <input
          value={shortcode}
          minLength={2}
          maxLength={32}
          pattern="[A-Za-z0-9_]+"
          required
          onChange={(event) => setShortcode(event.target.value)}
        />
      </label>
      <label>
        {t('emoji.image')}
        <input
          key={round}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          required
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <CategoryField value={category} onChange={setCategory} />
      {error && <ErrorMessage message={error} />}
      <button className="primary" type="submit" disabled={busy}>
        {t('emoji.add')}
      </button>
    </form>
  );
}

interface Result {
  added: number;
  failed: string[];
  skipped: number;
}

function EmojiCollection() {
  const { update } = useEmojis();
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState('');
  const [round, setRound] = useState(0);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setError('');
    setResult(null);
    setProgress('…');
    const done: Result = { added: 0, failed: [], skipped: 0 };
    try {
      const { items: found, skipped } = await readCollection(files);
      done.skipped = skipped;
      for (const [i, item] of found.entries()) {
        setProgress(`${i + 1} / ${found.length}`);
        try {
          const group = category.trim() || item.folder;
          update((await uploadEmoji(item.shortcode, item.file, group)).items);
          done.added += 1;
        } catch (cause) {
          done.failed.push(`${item.shortcode}: ${errorMessage(cause)}`);
        }
      }
      setResult(done);
      setFiles([]);
      setRound((value) => value + 1);
    } catch {
      setError(t('emoji.badZip'));
    } finally {
      setProgress('');
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="collection-title">
      <h2 id="collection-title">{t('emoji.collection')}</h2>
      <p className="muted">{t('emoji.collectionIntro')}</p>
      <label>
        {t('emoji.files')}
        <input
          key={round}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,.zip"
          multiple
          required
          onChange={(event) => setFiles([...(event.target.files ?? [])])}
        />
      </label>
      <CategoryField value={category} onChange={setCategory} />
      {error && <ErrorMessage message={error} />}
      {result && <p role="status">{t('emoji.added', { count: result.added })}</p>}
      {result && result.skipped > 0 && (
        <ErrorMessage
          message={t('emoji.skipped', { count: result.skipped, max: MAX_FILES })}
        />
      )}
      {result && result.failed.length > 0 && (
        <ErrorMessage message={result.failed.slice(0, 10).join(' · ')} />
      )}
      <button className="primary" type="submit" disabled={progress !== ''}>
        {progress || t('emoji.addCollection')}
      </button>
    </form>
  );
}
