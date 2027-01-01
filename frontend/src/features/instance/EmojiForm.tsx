import { type SubmitEvent, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { ErrorMessage } from '../../shared/components/Status';
import { removeEmoji, uploadEmoji } from '../../shared/emoji/api';
import { useEmojis } from '../../shared/emoji/context';
import { t } from '../../shared/i18n';

export function EmojiForm() {
  const { emojis, update } = useEmojis();
  const [shortcode, setShortcode] = useState('');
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
      update((await uploadEmoji(shortcode, file)).items);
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
      {emojis.length > 0 && (
        <ul className="emoji-list">
          {emojis.map((emoji) => (
            <li key={emoji.shortcode}>
              <img className="emoji" src={emoji.url} alt="" />
              <code>:{emoji.shortcode}:</code>
              <ConfirmButton
                label={t('common.remove')}
                question={t('emoji.removeQuestion')}
                onConfirm={async () => update((await removeEmoji(emoji.shortcode)).items)}
              />
            </li>
          ))}
        </ul>
      )}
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
      {error && <ErrorMessage message={error} />}
      <button className="primary" type="submit" disabled={busy}>
        {t('emoji.add')}
      </button>
    </form>
  );
}
