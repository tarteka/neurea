// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mentionedHandle } from './mentioned-handle';

const link = (href: string, text: string) => {
  const a = document.createElement('a');
  a.setAttribute('href', href);
  a.textContent = text;
  return a;
};

describe('mentionedHandle', () => {
  it('completa el dominio y no confunde otros enlaces', () => {
    expect(mentionedHandle(link('https://tkm.eus/@joxe', '@joxe'))).toBe('@joxe@tkm.eus');
    expect(mentionedHandle(link('https://a.example/@eva', '@eva@b.example'))).toBe(
      '@eva@b.example',
    );
    expect(mentionedHandle(link('https://a.example/tags/x', '#x'))).toBeNull();
    expect(mentionedHandle(link('/cuentas/1', '@eva'))).toBeNull();
  });
});
