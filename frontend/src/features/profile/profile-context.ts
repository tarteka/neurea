import { createContext, useContext } from 'react';
import type { Profile } from './api';

export interface ProfileState {
  profile: Profile | null;
  error: string;
  setProfile(profile: Profile): void;
  reload(): void;
}

export const ProfileContext = createContext<ProfileState | null>(null);

export function useProfile(): ProfileState {
  const state = useContext(ProfileContext);
  if (!state) throw new Error('Falta ProfileProvider.');
  return state;
}
