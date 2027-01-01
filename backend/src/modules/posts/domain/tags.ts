export const MAX_TAGS = 10;

// Debe tener alguna letra: "#1" no es una etiqueta.
export const HASHTAG_PATTERN = /(?<![\p{L}\p{N}_/#&])#([\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu;

/** En minúsculas, para agruparlas sin distinguir cómo se escribieron. */
export function extractTags(content: string): string[] {
  const tags = [...content.matchAll(HASHTAG_PATTERN)].map(([, tag]) =>
    tag!.toLowerCase(),
  );
  return [...new Set(tags)].slice(0, MAX_TAGS);
}
