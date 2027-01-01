import { createContext, useContext } from 'react';

export interface Session {
  status: 'loading' | 'offline' | 'anonymous' | 'authenticated';
  login(username: string, password: string, code?: string): Promise<void>;
  logout(): Promise<void>;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('Falta SessionProvider.');
  return session;
}
