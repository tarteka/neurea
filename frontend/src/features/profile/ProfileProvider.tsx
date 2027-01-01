import { type ReactNode, useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { getProfile, type Profile } from './api';
import { ProfileContext } from './profile-context';

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getProfile(controller.signal).then(
      (found) => {
        setProfile(found);
        setError('');
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const reload = () => setAttempt((value) => value + 1);

  return (
    <ProfileContext value={{ profile, error, setProfile, reload }}>
      {children}
    </ProfileContext>
  );
}
