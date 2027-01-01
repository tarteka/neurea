/** Vista previa del primer enlace de una publicación. */
export interface LinkCard {
  id: string;
  url: string;
  /** Null si la página no se pudo leer o no dice cómo se llama. */
  title: string | null;
  description: string;
  hasImage: boolean;
  fetchedAt: Date;
}

export interface FetchedCard {
  title: string;
  description: string;
  /** WebP reducido, guardado aquí para que el navegador no llame a otro sitio. */
  image: Uint8Array | null;
}

export interface LinkCardRepository {
  findByUrls(urls: string[]): Promise<LinkCard[]>;
  save(url: string, card: FetchedCard | null): Promise<void>;
  image(id: string): Promise<Uint8Array | null>;
}

const ANCHOR = /<a\s[^>]*?href="(https?:\/\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;

/** El primer enlace del HTML que no es una mención ni una etiqueta. */
export function firstLink(html: string): string | null {
  for (const [, href = '', inner = ''] of html.matchAll(ANCHOR)) {
    if (/^\s*[@#]/.test(inner.replace(/<[^>]*>/g, ''))) continue;
    const url = href.replaceAll('&amp;', '&');
    if (url.length <= 2000 && URL.canParse(url)) return url;
  }
  return null;
}
