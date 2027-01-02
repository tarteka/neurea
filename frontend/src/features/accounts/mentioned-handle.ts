const MENTION = /^@([\p{L}\p{N}_.-]+)(?:@([\p{L}\p{N}.-]+))?$/u;

/** `@usuario@dominio` de un enlace de mención; sin dominio, el de la dirección. */
export function mentionedHandle(link: Element): string | null {
  const found = MENTION.exec(link.textContent.trim());
  const href = link.getAttribute('href') ?? '';
  if (!found || !/^https?:\/\//i.test(href)) return null;
  const [, name, domain = new URL(href).host] = found;
  return `@${name}@${domain}`;
}
