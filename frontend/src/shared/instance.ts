import { createContext, useContext } from 'react';

export interface Instance {
  name: string;
  description: string;
  handle: string | null;
  logoUrl: string | null;
  /** Código fuente de esta instancia, si se ha indicado. */
  sourceUrl?: string | null;
}

export interface InstanceState extends Instance {
  update(instance: Instance): void;
}

/** Lo que se muestra mientras no llega la respuesta del servidor. */
export const InstanceContext = createContext<InstanceState>({
  name: 'Neurea',
  description: '',
  handle: null,
  logoUrl: null,
  update: () => {},
});

export const useInstance = () => useContext(InstanceContext);

export const DEFAULT_LOGO = '/favicon.svg';
