import { useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage } from '../../shared/components/Status';
import { getFollowedTags, setTagFollowed } from './api';
import { useLoad } from './useLoad';
import { t } from '../../shared/i18n';

export function FollowTagButton({ tag }: { tag: string }) {
  const { data, setData, error, setError } = useLoad(getFollowedTags);
  const [busy, setBusy] = useState(false);
  const name = tag.normalize('NFC').toLowerCase();
  const followed = data?.tags.includes(name) ?? false;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      setData(await setTagFollowed(name, !followed));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {data && (
        <button type="button" disabled={busy} onClick={() => void toggle()}>
          {followed ? t('tags.unfollowTag') : t('tags.followTag')}
        </button>
      )}
      {error && <ErrorMessage message={error} />}
    </>
  );
}
