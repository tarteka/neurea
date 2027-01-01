import { useEffect } from 'react';
import { useInstance } from '../instance';

export function useDocumentTitle(title: string): void {
  const { name } = useInstance();
  useEffect(() => {
    document.title = `${title} · ${name}`;
  }, [title, name]);
}
