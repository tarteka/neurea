import { createContext, useContext } from 'react';

export interface CustomEmoji {
  shortcode: string;
  url: string;
  category?: string;
}

export const EmojiContext = createContext<{
  emojis: CustomEmoji[];
  update(emojis: CustomEmoji[]): void;
}>({ emojis: [], update: () => {} });

export const useEmojis = () => useContext(EmojiContext);
